/**
 * Escape text before putting it inside an HTML email.
 *
 * Values such as workspace names are typed by users; without escaping, a
 * name like `<a href=…>` would render as markup in the recipient's inbox.
 */
const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}
