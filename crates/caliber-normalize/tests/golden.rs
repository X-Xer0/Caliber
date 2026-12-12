use chrono::{DateTime, Utc};
use serde_json::Value;

const FIXTURE: &str = include_str!("fixtures/normalize.json");

fn parse_ts(value: &Value) -> i64 {
    let text = value.as_str().expect("timestamp must be a string");
    DateTime::parse_from_rfc3339(text)
        .expect("timestamp must be RFC3339")
        .timestamp_millis()
}

#[test]
fn normalization_matches_frozen_js_goldens() {
    let fixture: Value = serde_json::from_str(FIXTURE).expect("fixture must be valid JSON");
    let now_text = fixture["now"].as_str().expect("fixture now");
    let now: DateTime<Utc> = DateTime::parse_from_rfc3339(now_text)
        .expect("fixture now must parse")
        .with_timezone(&Utc);

    let inputs = fixture["inputs"].as_array().expect("inputs array");
    let expected = fixture["expected"].as_array().expect("expected array");
    assert_eq!(inputs.len(), expected.len());

    for (input, want) in inputs.iter().zip(expected.iter()) {
        let source = input["source"].as_str().expect("source");
        let got = caliber_normalize::normalize_scraped_job(&input["job"], source, now);

        let mut got_obj = got.as_object().expect("job object").clone();
        let mut want_obj = want.as_object().expect("expected object").clone();

        // Generation-time millisecond skew between JS calls is not behaviour.
        for key in ["postedAt", "scrapedAt"] {
            let diff = (parse_ts(&got_obj[key]) - parse_ts(&want_obj[key])).abs();
            assert!(
                diff <= 1500,
                "{key} drifted by {diff}ms for job {}",
                want_obj["jobId"]
            );
            got_obj.remove(key);
            want_obj.remove(key);
        }

        assert_eq!(
            Value::Object(got_obj),
            Value::Object(want_obj),
            "normalized job mismatch for input {input}"
        );
    }
}

#[test]
fn skill_boundaries_match_js() {
    // "js" alias must not fire inside "json"; "sql" not inside "mysql".
    assert!(caliber_normalize::extract_skills("I use json daily").is_empty());
    assert_eq!(
        caliber_normalize::extract_skills("mysql and sql"),
        vec!["MySQL".to_owned(), "SQL".to_owned()]
    );
    assert_eq!(
        caliber_normalize::extract_skills("modern c++ work"),
        vec!["C++".to_owned()]
    );
}
