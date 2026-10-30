//! ECMAScript compliance cases checked against V8 (Node 24; Bun prints the
//! same file). Generator `tests/cometix/ecma_cases.mjs`, fixture
//! `tests/cometix/ecma_cases.tsv`: pattern and input as UTF-16 code units,
//! fed the way a caller emulating JavaScript
//! `new RegExp(pattern, flags).exec(input)` does. Without `u`/`v` both are
//! code units (`find_from_ucs2`); with them the pattern is read as code points
//! (StringToCodePoints, a lone surrogate kept as itself) and so is the input
//! (`find_from_utf16`).
#![cfg(feature = "utf16")]

fn code_points(units: &[u32]) -> Vec<u32> {
    char::decode_utf16(
        units
            .iter()
            .map(|unit| u16::try_from(*unit).expect("code unit")),
    )
    .map(|decoded| match decoded {
        Ok(c) => u32::from(c),
        Err(lone) => u32::from(lone.unpaired_surrogate()),
    })
    .collect()
}

fn code_units(field: &str) -> Vec<u32> {
    if field.is_empty() {
        return Vec::new();
    }
    field
        .split(' ')
        .map(|unit| u32::from_str_radix(unit, 16).expect("hex code unit"))
        .collect()
}

#[test]
fn ecma_cases_match_v8() {
    let fixture = include_str!("cometix/ecma_cases.tsv");
    let mut failures = Vec::new();
    for line in fixture.lines() {
        let fields = line.split('\t').collect::<Vec<_>>();
        let [name, pattern, flags, input, expected] = fields[..] else {
            panic!("malformed line: {line:?}");
        };
        let input = code_units(input)
            .into_iter()
            .map(|unit| u16::try_from(unit).expect("code unit"))
            .collect::<Vec<_>>();
        let unicode = flags.contains('u') || flags.contains('v');
        let pattern = if unicode {
            code_points(&code_units(pattern))
        } else {
            code_units(pattern)
        };
        let actual = match regress::Regex::from_unicode(pattern.into_iter(), flags) {
            Err(_) => "error".to_string(),
            Ok(regex) => {
                let matched = if unicode {
                    regex.find_from_utf16(&input, 0).next()
                } else {
                    regex.find_from_ucs2(&input, 0).next()
                };
                match matched {
                    None => "none".to_string(),
                    Some(matched) => format!("{} {}", matched.start(), matched.end()),
                }
            }
        };
        if actual != expected {
            failures.push(format!("{name}: V8 {expected}, regress {actual}"));
        }
    }
    assert!(
        failures.is_empty(),
        "{} of {} cases differ from V8:\n{}",
        failures.len(),
        fixture.lines().count(),
        failures.join("\n")
    );
}
