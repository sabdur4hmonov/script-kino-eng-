export async function loadDemo() {
  const [video, captions] = await Promise.all([
    fetch('/demo/tears-of-steel.mp4'),
    fetch('/demo/tears-of-steel.en.srt'),
  ])
  if (!video.ok || !captions.ok) throw new Error('Demo unavailable')
  const [blob, subtitles] = await Promise.all([video.blob(), captions.text()])
  return { file: new File([blob], 'Tears of Steel.mp4', { type: 'video/mp4' }), subtitles }
}
