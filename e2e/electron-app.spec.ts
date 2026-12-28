import { test, expect, _electron as electron } from '@playwright/test';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('Real Electron app launches and exercises core, UX Revamp, settings, and PIN lock', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'messenger-e2e-'));
  const packagedExe = process.env.PACKAGED_EXE;
  const app = await electron.launch({
    ...(packagedExe ? { executablePath: packagedExe, args: [] } : { args: ['.'] }),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      MESSENGER_USER_DATA_DIR: userDataDir,
    },
  });

  try {
    const mainWin = await app.firstWindow();
    await mainWin.waitForLoadState('domcontentloaded');
    mainWin.on('console', (msg) => {
      if (msg.type() === 'error') console.error('[MAINWIN CONSOLE ERROR]', msg.text());
    });
    mainWin.on('pageerror', (err) => console.error('[MAINWIN PAGEERROR]', err));

    await expect(mainWin.locator('#sidebar-left')).toBeVisible();
    await expect(mainWin.locator('#sidebar-right')).toBeVisible();

    // 1. Verify contextIsolation & nodeIntegration=false on mainWindow
    const hasNodeRequire = await mainWin.evaluate(
      () => typeof (window as unknown as { require?: unknown }).require !== 'undefined',
    );
    expect(hasNodeRequire).toBe(false);

    // 2. Verify initial Messenger profile rendered & BrowserView attached
    await expect(mainWin.locator('#profiles-list .profile-btn')).toHaveCount(1);
    await mainWin.waitForTimeout(2500);
    const viewInfo = await app.evaluate(() => {
      const fn = (globalThis as unknown as {
        __e2eInspect?: () => { hasView: boolean; bounds: unknown; urls: string[] };
      }).__e2eInspect;
      return fn ? fn() : null;
    });
    console.log('[E2E VIEW INFO]', JSON.stringify(viewInfo));
    expect(viewInfo?.hasView).toBe(true);
    expect(viewInfo?.urls.some((u) => /facebook\.com|messenger\.com/.test(u))).toBe(true);

    // 2b. Verify Vietnamese UI text (no mojibake) & hidden file input (CSP inline style)
    await mainWin.locator('#btn-add-profile').click();
    await expect(mainWin.locator('#modal-title')).toContainText('Thêm tài khoản Messenger');
    await expect(mainWin.locator('#modal-save')).toHaveText('Lưu');
    await expect(mainWin.locator('#avatar-input')).not.toBeVisible();
    await mainWin.locator('#modal-cancel').click();

    // 3. Switch to Discord service -> empty state, then add a Discord profile
    await mainWin.locator('#btn-service-discord').click();
    await expect(mainWin.locator('.profiles-empty')).toBeVisible();

    await mainWin.locator('#btn-add-profile').click();
    await expect(mainWin.locator('#modal-overlay')).toBeVisible();
    await mainWin.locator('#profile-name-input').fill('Discord Test');
    await mainWin.locator('#modal-save').click();
    await expect(mainWin.locator('#profiles-list .profile-btn')).toHaveCount(1);

    // 4. Switch back to Messenger
    await mainWin.locator('#btn-service-messenger').click();
    await expect(mainWin.locator('#profiles-list .profile-btn')).toHaveCount(1);

    // 5. Open Settings Window and test both tabs (System + UX Revamp)
    await mainWin.locator('#btn-settings').click();
    await expect
      .poll(() => app.windows().some((w) => w.url().includes('settings.html')), { timeout: 10000 })
      .toBe(true);
    const settingsWin = app.windows().find((w) => w.url().includes('settings.html'))!;
    settingsWin.on('pageerror', (err) => console.error('[SETTINGS PAGEERROR]', err));
    settingsWin.on('console', (msg) => {
      if (msg.type() === 'error') console.error('[SETTINGS CONSOLE ERROR]', msg.text());
    });
    await settingsWin.waitForLoadState('domcontentloaded');
    await expect(settingsWin.locator('#tab-system')).toBeVisible();

    // Toggle blockSeen in System tab (click the visible switch label)
    console.log('[E2E] Clicking blockSeen');
    const blockSeenSwitch = settingsWin.locator('label.setting-row:has(#block-seen)');
    await blockSeenSwitch.scrollIntoViewIfNeeded();
    await blockSeenSwitch.click();
    await expect(settingsWin.locator('#block-seen')).toBeChecked();

    // Switch to UX Revamp tab, verify PopupApp mounted, and toggle a UX setting (OLED skin)
    console.log('[E2E] Switching to UX tab');
    const uxTabBtn = settingsWin.locator('.tab-btn[data-tab="ux"]');
    await uxTabBtn.scrollIntoViewIfNeeded();
    await uxTabBtn.click({ force: true });
    console.log('[E2E] Clicked UX tab');
    await expect(settingsWin.locator('#tab-ux')).toBeVisible();
    await expect(settingsWin.locator('#ux-revamp-mount')).toBeVisible();

    // Verify PopupApp rendered inside Shadow DOM in Vietnamese
    const uxPopupText = await settingsWin.evaluate(() => {
      const host = document.getElementById('ux-revamp-mount');
      return host?.shadowRoot?.querySelector('.popup-root')?.textContent || '';
    });
    expect(uxPopupText).toContain('Giao diện & UX Revamp');
    expect(uxPopupText).toContain('Làm mờ riêng tư');

    console.log('[E2E] Closing settingsWin');
    await settingsWin.close();

    // 6. Test App Lock PIN setup + verify
    console.log('[E2E] Testing PIN lock');
    await mainWin.locator('#btn-lock').click();
    await expect(mainWin.locator('#lock-screen')).toHaveClass(/active/);
    for (const d of ['1', '2', '3', '4']) {
      await mainWin.locator(`.pin-key[data-key="${d}"]`).click();
    }
    await expect(mainWin.locator('#lock-message')).toContainText('Xác nhận');
    for (const d of ['1', '2', '3', '4']) {
      await mainWin.locator(`.pin-key[data-key="${d}"]`).click();
    }
    await expect(mainWin.locator('#lock-screen')).not.toHaveClass(/active/, { timeout: 3000 });

    // Lock again and verify wrong PIN then right PIN
    await mainWin.locator('#btn-lock').click();
    await expect(mainWin.locator('#lock-screen')).toHaveClass(/active/);
    for (const d of ['0', '0', '0', '0']) {
      await mainWin.locator(`.pin-key[data-key="${d}"]`).click();
    }
    await expect(mainWin.locator('#lock-message')).toContainText('Sai mã PIN');
    for (const d of ['1', '2', '3', '4']) {
      await mainWin.locator(`.pin-key[data-key="${d}"]`).click();
    }
    await expect(mainWin.locator('#lock-screen')).not.toHaveClass(/active/, { timeout: 5000 });
    console.log('[E2E] All assertions passed!');
  } finally {
    try {
      const pid = app.process()?.pid;
      if (pid && process.platform === 'win32') {
        execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
      } else {
        app.process()?.kill('SIGKILL');
      }
    } catch {
      // ignore
    }
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      // ignore temp cleanup lock
    }
  }
});
