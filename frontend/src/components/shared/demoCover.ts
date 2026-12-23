const demoCovers = ['1.jpg', '10.jpg', '11.jpg', '12.jpg', '13.jpg']

/** Illustration only; ArticleCover replaces it when the article has its own image. */
export function demoCoverFor(code: number) {
  return import.meta.env.BASE_URL + 'demo-covers/' + demoCovers[Math.abs(code) % demoCovers.length]
}
