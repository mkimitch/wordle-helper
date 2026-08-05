import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const packageJson = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const require = createRequire(import.meta.url);

test('installation has no project-level preinstall hook', () => {
	assert.equal(packageJson.scripts?.preinstall, undefined);
	assert.equal(fs.existsSync(new URL('../preinstall.js', import.meta.url)), false);
});

test('PostCSS ignores absolute and traversing source maps when from is unset', async () => {
	const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'wordle-postcss-'));
	const workingDirectory = path.join(temporaryDirectory, 'work');
	const sourceMapPath = path.join(temporaryDirectory, 'controlled-secret.map');
	const marker = 'WORDLE_POSTCSS_CONTROLLED_MARKER';
	const originalDirectory = process.cwd();
	const originalReadFileSync = fs.readFileSync;
	const observedReads = [];

	fs.mkdirSync(workingDirectory);
	fs.writeFileSync(
		sourceMapPath,
		JSON.stringify({
			version: 3,
			file: 'output.css',
			sources: ['private.js'],
			sourcesContent: [marker],
			names: [],
			mappings: '',
		}),
	);

	try {
		process.chdir(workingDirectory);
		fs.readFileSync = function (file, ...args) {
			if (typeof file === 'string' && path.resolve(file) === sourceMapPath) observedReads.push(file);
			return originalReadFileSync.call(this, file, ...args);
		};

		const cssLoaderRequire = createRequire(require.resolve('css-loader/package.json'));
		const postcss = cssLoaderRequire('postcss');

		for (const annotation of [sourceMapPath, '../controlled-secret.map']) {
			const result = await postcss().process(`a {}\n/*# sourceMappingURL=${annotation} */`);
			assert.equal(result.map?.toString().includes(marker) ?? false, false);
		}

		assert.deepEqual(observedReads, []);
	} finally {
		fs.readFileSync = originalReadFileSync;
		process.chdir(originalDirectory);
		fs.rmSync(temporaryDirectory, { recursive: true, force: true });
	}
});
