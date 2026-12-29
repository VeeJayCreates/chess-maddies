import { expect, it } from 'vitest';
import { nameAllowed, randomName } from '../src/accounts/names';
import { infoPage } from '../src/info-pages';

it('blocks offensive and official-looking names, however they are spelled', () => {
  for (const name of ['FuckYou', 'f_u_c_k', 'b1tch99', 'Madarchod', 'Admin', 'adm1n_1', 'Chess_Maddies', 'Hitler88']) expect(nameAllowed(name), name).toBe(false);
});

it('leaves ordinary names alone', () => {
  for (const name of ['Harshit', 'Akshita_07', 'Nazir', 'Badminton', 'Peacock', 'Dickens', 'Grapes', 'Torpedo', 'Magnus_2026', randomName()]) {
    expect(nameAllowed(name), name).toBe(true);
  }
});

it('has the pages Google Play asks for, each with a way to get in touch', async () => {
  for (const name of ['privacy', 'terms', 'delete-account']) {
    const page = infoPage(name)!;
    expect(page.headers.get('content-type')).toContain('text/html');
    expect(await page.text()).toContain('mailto:');
  }
  for (const name of ['', 'rooms', 'constructor', '__proto__']) expect(infoPage(name)).toBeNull();
});
