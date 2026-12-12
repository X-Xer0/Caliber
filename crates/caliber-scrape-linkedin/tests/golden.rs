use serde_json::json;

const SEARCH_HTML: &str = include_str!("fixtures/search.html");
const DETAIL_HTML: &str = include_str!("fixtures/detail.html");

#[test]
fn search_fixture_yields_job_ids_skipping_missing_urn() {
    assert_eq!(
        caliber_scrape_linkedin::parse_search_ids(SEARCH_HTML),
        vec!["111".to_owned(), "222".to_owned()]
    );
}

#[test]
fn detail_fixture_matches_python_contract() {
    let job = caliber_scrape_linkedin::parse_job_detail(DETAIL_HTML, "111");
    assert_eq!(
        job,
        json!({
            "time_posted": "2 days ago",
            "company_name": "Acme Corp",
            "job_title": "Frontend Developer",
            "num_applicants": 42,
            "job_id": "111",
            "job_link": "https://www.linkedin.com/jobs/view/111",
            "job_location": "Pune, Maharashtra",
            "description": "Build React apps and shipui features."
        })
    );
}

#[test]
fn urls_are_percent_encoded() {
    assert_eq!(
        caliber_scrape_linkedin::search_url("machine learning", "Pune, India", 25),
        "https://www.linkedin.com/jobs/search?keywords=machine%20learning&location=Pune%2C%20India&start=25"
    );
    assert_eq!(
        caliber_scrape_linkedin::detail_url("111"),
        "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/111"
    );
}
