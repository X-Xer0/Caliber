use chrono::{DateTime, Utc};
use serde_json::Value;

const FIXTURE: &str = include_str!("fixtures/recommend.json");

fn approx_equal(left: f64, right: f64) -> bool {
    (left - right).abs() <= 1e-6
}

#[test]
fn engine_matches_frozen_python_goldens() {
    let fixture: Value = serde_json::from_str(FIXTURE).expect("fixture must be valid JSON");
    let now: DateTime<Utc> = DateTime::parse_from_rfc3339(fixture["now"].as_str().unwrap())
        .expect("fixture now")
        .with_timezone(&Utc);

    let payload = &fixture["payload"];
    let user = caliber_engine::parse_user(&payload["user_profile"]).expect("user parses");
    let jobs: Vec<caliber_engine::Job> = payload["jobs"]
        .as_array()
        .expect("jobs array")
        .iter()
        .map(caliber_engine::parse_job)
        .collect::<Result<Vec<_>, _>>()
        .expect("jobs parse");
    let top_k = payload["top_k"].as_u64().expect("top_k") as usize;

    let items = caliber_engine::recommend(&user, &jobs, top_k, now);
    let got_ids: Vec<String> = items.iter().map(|item| item.job.job_id.clone()).collect();
    let want_ids: Vec<String> = fixture["expected"]["job_ids"]
        .as_array()
        .expect("job_ids")
        .iter()
        .map(|value| value.as_str().unwrap().to_owned())
        .collect();
    assert_eq!(got_ids, want_ids, "recommendation order");

    for (item, want) in items.iter().zip(fixture["expected"]["items"].as_array().unwrap()) {
        assert_eq!(item.job.job_id, want["job_id"].as_str().unwrap());
        let want_score = want["score"].as_f64().unwrap();
        assert!(
            approx_equal(item.score, want_score),
            "score for {}: got {} want {}",
            item.job.job_id,
            item.score,
            want_score
        );
        assert_eq!(
            item.reasons,
            want["reasons"]
                .as_array()
                .unwrap()
                .iter()
                .map(|r| r.as_str().unwrap().to_owned())
                .collect::<Vec<_>>(),
            "reasons for {}",
            item.job.job_id
        );
        let got_json = item.features.to_json(&item.job.role_family);
        for (key, want_value) in want["features"].as_object().unwrap() {
            if key == "extra" {
                continue;
            }
            let got_value = got_json[key].as_f64().unwrap_or(f64::NAN);
            let want_number = want_value.as_f64().unwrap_or(f64::NAN);
            assert!(
                approx_equal(got_value, want_number),
                "feature {key} for {}: got {got_value} want {want_number}",
                item.job.job_id
            );
        }
    }
}

#[test]
fn token_sort_ratio_matches_difflib_basics() {
    assert!(approx_equal(
        caliber_engine::token_sort_ratio("machine learning engineer", "engineer learning machine"),
        1.0
    ));
    assert!(approx_equal(caliber_engine::sequence_ratio("", ""), 1.0));
    assert!(approx_equal(caliber_engine::sequence_ratio("abc", "xyz"), 0.0));
    let ratio = caliber_engine::token_sort_ratio("ai/ml intern", "machine learning engineer");
    assert!((0.0..=1.0).contains(&ratio));
}
