use serde_json::Value;

const FIXTURE: &str = include_str!("fixtures/resume.json");

#[test]
fn resume_text_pipeline_matches_frozen_python_goldens() {
    let fixture: Value = serde_json::from_str(FIXTURE).expect("fixture must be valid JSON");
    for case in fixture["cases"].as_array().expect("cases") {
        let name = case["name"].as_str().expect("case name");
        let text = case["text"].as_str().expect("case text");
        let want = &case["expected"];

        let output = caliber_resume::analyze_text(text, "local");
        let parsed = &output["parsed_resume"];
        let profile = &output["user_profile"];

        assert_eq!(parsed["skills"], want["skills"], "skills for {name}");
        assert_eq!(parsed["seniority"], want["seniority"], "seniority for {name}");
        assert_eq!(
            parsed["sections"], want["sections"],
            "sections for {name}"
        );
        assert_eq!(
            parsed["extracted_text_preview"], want["extracted_text_preview"],
            "preview for {name}"
        );
        assert_eq!(
            profile["preferred_roles"], want["preferred_roles"],
            "preferred_roles for {name}"
        );
        assert_eq!(
            profile["preferred_role_families"], want["preferred_role_families"],
            "preferred_role_families for {name}"
        );

        let got_roles = parsed["inferred_roles"].as_array().expect("roles");
        let want_roles = want["inferred_roles"].as_array().expect("want roles");
        assert_eq!(got_roles.len(), want_roles.len(), "role count for {name}");
        for (got, expected) in got_roles.iter().zip(want_roles.iter()) {
            assert_eq!(got["role"], expected["role"], "role order for {name}");
            let diff = (got["confidence"].as_f64().unwrap()
                - expected["confidence"].as_f64().unwrap())
            .abs();
            assert!(diff <= 1e-9, "confidence for {name}: {diff}");
        }
    }
}
