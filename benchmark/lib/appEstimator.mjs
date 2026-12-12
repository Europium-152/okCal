/**
 * Runs the app's real services/aiService.ts under Node, so the benchmark uses
 * the same prompt, request and response parsing as the app, with no copy to
 * drift out of date. Only the React Native pieces are stubbed.
 */
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ts = createRequire(import.meta.url)('typescript');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const source = await readFile(path.join(ROOT, 'services', 'aiService.ts'), 'utf8');
const compiled =
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText + '\nexports.__parseNutrition = parseNutrition;';

/** Stands in for the browser API the app uses to base64-encode the photo. */
class FileReaderStub {
  readAsDataURL(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = `data:${blob.type};base64,${Buffer.from(buf).toString('base64')}`;
      this.onloadend();
    }, (error) => this.onerror(error));
  }
}

const quietConsole = { log() {}, warn() {}, error() {} };

/** Width and height from a PNG header. */
function pngSize(buf) {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/**
 * @param apiKey OpenAI key handed to the app code
 * @param send   (url, init) => Response; receives the app's OpenAI request
 */
export function loadAiService({ apiKey, send }) {
  const stubs = {
    'expo-image-manipulator': {
      SaveFormat: { JPEG: 'jpeg' },
      async manipulateAsync(uri, actions) {
        const size = pngSize(await readFile(uri));
        // The app only resizes photos above 1024x768; Nutrition5k is 640x480.
        if (actions.length) throw new Error('Image resizing is not supported in the benchmark');
        return { uri, ...size };
      },
    },
    '@/utils/storage': { getOpenAIApiKey: async () => apiKey },
  };

  const appFetch = async (url, init) => {
    if (init) return send(url, init);
    return new Response(new Blob([await readFile(url)], { type: 'image/png' }));
  };

  const module = { exports: {} };
  new Function('require', 'module', 'exports', 'fetch', 'FileReader', 'console', compiled)(
    (name) => {
      if (!(name in stubs)) throw new Error(`aiService.ts imports "${name}": add a stub for it`);
      return stubs[name];
    },
    module,
    module.exports,
    appFetch,
    FileReaderStub,
    quietConsole
  );

  return {
    processFoodImage: module.exports.processFoodImage,
    processFoodDescription: module.exports.processFoodDescription,
    parseNutrition: module.exports.__parseNutrition,
  };
}
