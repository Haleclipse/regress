//! ECMAScript compliance cases checked against V8 (Node 24; Bun prints the
//! same file). Generator `tests/cometix/ecma_cases.mjs`, fixture
//! `tests/cometix/ecma_cases.tsv`: pattern and input as UTF-16 code units,
//! fed to `Regex::from_unicode` and `find_from_ucs2` the way a caller
//! emulating JavaScript `new RegExp(pattern, flags).exec(input)` does.
#![cfg(feature = "utf16")]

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
        let actual = match regress::Regex::from_unicode(code_units(pattern).into_iter(), flags) {
            Err(_) => "error".to_string(),
            Ok(regex) => match regex.find_from_ucs2(&input, 0).next() {
                None => "none".to_string(),
                Some(matched) => format!("{} {}", matched.start(), matched.end()),
            },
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
