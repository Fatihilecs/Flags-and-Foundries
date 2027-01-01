# Reporting security issues

Keep private data out of public issues. Use **Security → Report a vulnerability** in the official repository if private reporting is enabled. If unavailable, ask the maintainer to enable a private channel without describing the vulnerability. Do not post secrets, live credentials, signing files, personal data, or exploitation instructions in issues or pull requests.

Provide the affected revision, affected feature, expected behavior and minimal safe reproduction in the private report. Use only a local test profile with synthetic data. Stop if unrelated user data becomes visible.

Maintainers should triage privately, rotate exposed credentials immediately, prepare a regression test and coordinate disclosure with the reporter. Public builds have no access to the private release system.
