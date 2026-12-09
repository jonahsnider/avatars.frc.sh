import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
	worker: {
		name: 'avatars-frc-sh',
		compatibilityDate: '2026-09-01',
		compatibilityFlags: ['nodejs_compat'],
		entrypoint: './src/index.ts',
		domains: ['avatars.frc.sh'],
		workersDev: false,
		previewUrls: false,
		cache: { enabled: true },
		env: {
			AVATARS: bindings.r2({ name: 'frc-avatars' }),
			CF_VERSION_METADATA: bindings.versionMetadata(),
			IMAGES: bindings.images(),
		},
		observability: { enabled: true },
	},
});
