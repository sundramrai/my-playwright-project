import { test, expect } from '../../Fixture/PageFixture'
import { TEST_DATA } from '../../TestData/testData'



test('Inventory Work fine when Product image are blocked', async function ({ page, loginpage, addcart }) {
    let block = 0;

    await test.step('Block image and open inventory', async function () {
        await page.route('**/*.{png,jpg,jpeg}', async route => {
            block++;
            await route.abort();
        })
        await loginpage.GotoInventory(TEST_DATA.urls.inventory);
    })

   await  test.step('Check image block and product shown', async () => {

        await expect(addcart.itemNames).toHaveCount(6);
        await expect.poll(() => block).toBeGreaterThanOrEqual(6);
    });

   await  test.step('Add item into Cart without Image', async function () {
        await addcart.ClickAddToCart();
        await expect(addcart.cartbadgeiconcount).toHaveText('2');
    })

})
