/* "Mango Tree Café", "mango  tree cafe" and "MANGO-TREE CAFE" are one place.
   lantern.name_key in the database does the same. */
export const keyOf = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll('&', 'and')
    .replace(/[\][\s!"#$%'()*+,./:;<=>?@\\^_`{|}~’‘“”•·–—-]+/g, '') || name.trim().toLowerCase()

function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]))
    row = next
  }
  return row[b.length]
}
/* Close, but not certain: a small typo, a missing "The", or a shorter name. Worth asking about. */
export function similar(a: string, b: string) {
  const [x, y] = [a, b]
    .map((name) => keyOf(name.replace(/^\s*the\s+/i, '')))
    .sort((p, q) => p.length - q.length)
  if (x === y) return true
  if (x.length < 5 || x.replace(/\D/g, '') !== y.replace(/\D/g, '')) return false // Part 1, Part 2
  return y.startsWith(x) || distance(x, y) <= (x.length < 9 ? 1 : 2)
}
