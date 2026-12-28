/* Public page a visitor opens from a link or QR code: /s/<survey id>?p=<collection point>&by=<interviewer> */
SurveyForm.page(document.getElementById('app'), location.pathname.split('/')[2], new URLSearchParams(location.search));
