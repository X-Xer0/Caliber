//! LinkedIn guest scraping ported from `linkedin.py` selectors and JSON
//! contract. Parsing is fixture-tested; live selector liveness against
//! LinkedIn is owned by manual smoke (selectors rot upstream).

use scraper::{Html, Selector};
use serde_json::{json, Map, Value};

fn sel(source: &str) -> Selector {
    Selector::parse(source).expect("static selector must parse")
}

fn text_concat(element: &scraper::ElementRef) -> String {
    element.text().collect::<String>().trim().to_owned()
}

fn text_collapsed(element: &scraper::ElementRef) -> String {
    element
        .text()
        .collect::<Vec<_>>()
        .join(" ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn first_text(html: &Html, source: &str) -> Option<String> {
    let selector = sel(source);
    html.select(&selector).next().map(|el| text_concat(&el))
}

pub fn parse_search_ids(html_text: &str) -> Vec<String> {
    let document = Html::parse_document(html_text);
    let card_selector = sel("div.job-search-card");
    let mut ids = Vec::new();
    for card in document.select(&card_selector) {
        if let Some(urn) = card.value().attr("data-entity-urn") {
            let job_id = urn.rsplit(':').next().unwrap_or(urn);
            if !job_id.is_empty() {
                ids.push(job_id.to_owned());
            }
        }
    }
    ids
}

pub fn parse_job_detail(html_text: &str, job_id: &str) -> Value {
    let document = Html::parse_document(html_text);

    let title = first_text(&document, "h2.topcard__title");
    let company = first_text(&document, "a.topcard__org-name-link");
    let location = first_text(&document, "span.topcard__flavor.topcard__flavor--bullet")
        .or_else(|| first_text(&document, "span.topcard__flavor--bullet"))
        .or_else(|| first_text(&document, "div.topcard__flavor-row span"));
    let time_posted = first_text(&document, "span.posted-time-ago__text");

    let description = [
        "div.show-more-less-html__markup",
        "section.show-more-less-html",
        "div.description__text",
    ]
    .iter()
    .find_map(|source| {
        let selector = sel(source);
        document
            .select(&selector)
            .next()
            .map(|el| text_collapsed(&el))
    })
    .unwrap_or_default();

    let num_applicants = first_text(&document, "figcaption.num-applicants__caption")
        .or_else(|| first_text(&document, "span.num-applicants__caption"))
        .and_then(|text| {
            let digits: String = text
                .chars()
                .skip_while(|ch| !ch.is_ascii_digit())
                .take_while(|ch| ch.is_ascii_digit())
                .collect();
            if digits.is_empty() {
                None
            } else {
                digits.parse::<i64>().ok()
            }
        });

    let mut out = Map::new();
    out.insert(
        "time_posted".into(),
        time_posted.map(Value::String).unwrap_or(Value::Null),
    );
    out.insert(
        "company_name".into(),
        company.map(Value::String).unwrap_or(Value::Null),
    );
    out.insert(
        "job_title".into(),
        title.map(Value::String).unwrap_or(Value::Null),
    );
    out.insert(
        "num_applicants".into(),
        num_applicants.map(Value::from).unwrap_or(Value::Null),
    );
    out.insert("job_id".into(), json!(job_id));
    out.insert(
        "job_link".into(),
        json!(format!("https://www.linkedin.com/jobs/view/{job_id}")),
    );
    out.insert(
        "job_location".into(),
        location.map(Value::String).unwrap_or(Value::Null),
    );
    out.insert("description".into(), json!(description));
    Value::Object(out)
}

/// Percent-encode one query/path component (unreserved set passes through).
pub fn percent_encode(value: &str) -> String {
    let mut out = String::new();
    for byte in value.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => {
                out.push(byte as char);
            }
            _ => out.push_str(&format!("%{byte:02X}")),
        }
    }
    out
}

pub fn search_url(keyword: &str, location: &str, start: usize) -> String {
    format!(
        "https://www.linkedin.com/jobs/search?keywords={}&location={}&start={}",
        percent_encode(keyword),
        percent_encode(location),
        start
    )
}

pub fn detail_url(job_id: &str) -> String {
    format!(
        "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/{}",
        percent_encode(job_id)
    )
}
