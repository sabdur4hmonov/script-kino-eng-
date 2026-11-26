export const FEEDBACK_URL = 'https://t.me/REPLACE_ME'
export const CF_ANALYTICS_TOKEN = ''

export function configuredFeedbackUrl(url = FEEDBACK_URL) {
  return url && !url.includes('REPLACE_ME') ? url : undefined
}

export const feedbackUrl = configuredFeedbackUrl()
