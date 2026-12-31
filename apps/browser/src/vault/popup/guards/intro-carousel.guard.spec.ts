import { IntroCarouselGuard } from "./intro-carousel.guard";

describe("IntroCarouselGuard", () => {
  it("goes straight to login, with no tour or sign-up offer", async () => {
    expect(await IntroCarouselGuard()).toBe(true);
  });
});
