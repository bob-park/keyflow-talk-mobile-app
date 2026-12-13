/**
 * The first `maxBytes` bytes of `body` as UTF-8 text; stops reading (and cancels the rest) once that many have come
 * or once `</head` has (any case, even split across chunks). A character cut in half at the limit decodes to U+FFFD,
 * which is fine for reading a `<head>`.
 */
export async function readHead(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<string> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  // `</head` is ASCII, which never sits inside a multi-byte character, so decoding each chunk on its own finds it;
  // the last 5 characters of the previous chunk catch it when it straddles two.
  const decoder = new TextDecoder();
  let tail = '';
  let headEnded = false;
  let size = 0;
  while (size < maxBytes && !headEnded) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
    const text = tail + decoder.decode(value);
    headEnded = /<\/head/i.test(text);
    tail = text.slice(-5);
  }
  if (size >= maxBytes || headEnded) await reader.cancel();
  const bytes = new Uint8Array(Math.min(size, maxBytes));
  let at = 0;
  for (const chunk of chunks) {
    const part = chunk.subarray(0, bytes.length - at);
    bytes.set(part, at);
    at += part.length;
  }
  return new TextDecoder().decode(bytes);
}
