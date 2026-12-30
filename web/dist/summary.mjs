// Plain-text completion message for the polite #notice live region.
// Uses counts computed the same way as the visible summary: passing = total checks - review.
export function summaryMessage(result, language) {
  const passed = result.checks.length - result.summary.review;
  const review = result.summary.review;
  if (language === 'ar') {
    return `اكتمل الفحص. النتيجة ${result.score} من 100. الفحوصات الناجحة: ${passed}. الفحوصات التي تحتاج إلى مراجعة: ${review}.`;
  }
  return `Audit complete. Score ${result.score} out of 100. Passing checks: ${passed}. Checks needing review: ${review}.`;
}
