import { execSync } from 'node:child_process';

/**
 * The tests run against the production build, because the bundled output is what dependency updates change.
 */
export default function globalSetup(): void {
    execSync('npm run build', { stdio: 'inherit' });
}
