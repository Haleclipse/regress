use crate::{DeltaBlock, FoldPair, GenUnicode};

impl GenUnicode {
    /// The table behind non-Unicode case-insensitive matching: ECMA-262
    /// `Canonicalize(rer, ch)` without `u`/`v` (§22.2.2.7.3) is `toUppercase`
    /// per the Unicode Default Case Conversion algorithm — the full mapping,
    /// so `SpecialCasing.txt`'s unconditional entries count — and it keeps
    /// `ch` when that result is not exactly one code unit (`ß` → "SS",
    /// `ᾀ` → "ἈΙ") or when it would take a character at or above 128 into
    /// ASCII (`ı` → "I", `ſ` → "S"). It reads code units, so nothing above
    /// U+FFFF folds or is folded into, even where the input is read as code
    /// points.
    pub(crate) fn generate_uppercase(&mut self) {
        let mut full_uppercase = std::collections::HashMap::new();
        for mapping in &self.special_casing {
            if mapping.conditions.is_empty() {
                full_uppercase.insert(mapping.codepoint.value(), mapping.uppercase.clone());
            }
        }

        let mut fold_pairs = Vec::new();

        for data in &self.data {
            let orig = data.codepoint.value();
            let folded = match full_uppercase.get(&orig) {
                Some(uppercase) if uppercase.len() == 1 => uppercase[0].value(),
                Some(_) => continue,
                None => match data.simple_uppercase_mapping {
                    Some(uppercase) => uppercase.value(),
                    None => continue,
                },
            };
            if folded == orig || (orig >= 0x80 && folded < 0x80) || orig > 0xFFFF || folded > 0xFFFF
            {
                continue;
            }
            fold_pairs.push(FoldPair { orig, folded });
        }

        let mut delta_blocks: Vec<DeltaBlock> = Vec::new();
        for fp in &fold_pairs {
            match delta_blocks.last_mut() {
                Some(ref mut db) if db.can_append(*fp) => db.append(*fp),
                _ => delta_blocks.push(DeltaBlock::create(*fp)),
            }
        }

        let mut lines = Vec::new();
        for db in &delta_blocks {
            lines.push(format!(
                "FoldRange::from({start:#04X}, {length}, {delta}, {modulo}),",
                start = db.first().orig,
                length = db.length(),
                delta = db.delta(),
                modulo = db.stride().unwrap_or(1),
            ));
        }

        self.scope.raw(format!(
            "pub(crate) const TO_UPPERCASE: [FoldRange; {}] = [\n    {}\n];",
            delta_blocks.len(),
            lines.join("\n    ")
        ));
    }
}
