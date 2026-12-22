import { copyFile, mkdir } from 'node:fs/promises'

// Serve only the recognition worker, LSTM runtimes and small EN/DE models.
// Nothing is fetched from a third-party CDN when a user selects an image.
const dest = 'public/ocr'
await mkdir(dest, { recursive: true })
await copyFile('node_modules/tesseract.js/LICENSE.md', dest + '/LICENSE-worker.txt')
await copyFile('node_modules/tesseract.js-core/LICENSE', dest + '/LICENSE-core.txt')
for (const file of ['worker.min.js', 'worker.min.js.LICENSE.txt']) {
  await copyFile('node_modules/tesseract.js/dist/' + file, dest + '/' + file)
}
for (const variant of ['', '-simd', '-relaxedsimd']) {
  const file = 'tesseract-core' + variant + '-lstm.wasm.js'
  await copyFile('node_modules/tesseract.js-core/' + file, dest + '/' + file)
}
for (const lang of ['eng', 'deu']) {
  const file = lang + '.traineddata.gz'
  await copyFile(
    'node_modules/@tesseract.js-data/' + lang + '/4.0.0_best_int/' + file,
    dest + '/' + file,
  )
}
