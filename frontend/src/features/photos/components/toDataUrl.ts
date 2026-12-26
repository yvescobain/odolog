/** 받은 사진을 img 에 넣을 주소로. Blob URL 과 달리 놓아줄 때를 챙기지 않아도 됨 */
export function toDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
