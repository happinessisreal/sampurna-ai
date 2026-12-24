/** The private link to a nutritionist's answer, remembered on the phone that sent the plan. */
const KEY = 'sampurna.review.v1'

export function savedReview(): string {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}
export function rememberReview(token: string) {
  try {
    if (token) localStorage.setItem(KEY, token)
    else localStorage.removeItem(KEY)
  } catch {
    /* storage unavailable: the link still works */
  }
}
/** The one in the address bar, else the remembered one. */
export const currentReview = () => new URLSearchParams(window.location.search).get('review') || savedReview()
