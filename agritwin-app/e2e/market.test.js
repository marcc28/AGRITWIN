const { device, element, by, expect, waitFor } = require('detox');

const { loginAsNewUser } = require('./helpers/auth');

describe('Market', () => {
  beforeEach(async () => {
    await device.launchApp({
      newInstance: true,
    });
  });

  it('shows market products', async () => {
    // Navegar fins a Market segons la navegació real de la teva app.
    await loginAsNewUser();

    await new Promise((resolve) => setTimeout(resolve, 15000));

    // Esperar que la pantalla principal sigui visible.
    await waitFor(element(by.id('home-screen')))
      .toBeVisible()
      .withTimeout(20000);

    await device.launchApp({
      newInstance: false,
      url: 'agritwin:///app/market',
    });

    // Comprovar que s'ha obert Market.
    await waitFor(element(by.id('market-screen')))
      .toBeVisible()
      .withTimeout(15000);

    // Esperar el primer producte.
    await waitFor(element(by.id('product-item-1')))
      .toBeVisible()
      .withTimeout(20000);

    await expect(element(by.id('product-name-1'))).toHaveText('Tomàquet');

    await expect(element(by.id('product-technical-name-1'))).toHaveText(
      'Solanum lycopersicum',
    );

    await expect(element(by.id('product-price-1'))).toHaveText('2.50 €');
  });
});
