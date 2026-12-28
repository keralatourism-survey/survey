/* Public page a visitor opens from a link or QR code: /s/<survey id>?p=<collection point>&by=<interviewer> */
{
  const q = new URLSearchParams(location.search);
  SurveyForm.page(document.getElementById('app'), UI.cloud ? q.get('id') || '' : location.pathname.split('/')[2], q); // GitHub Pages: s.html?id=…
}
