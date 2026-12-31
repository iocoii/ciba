# Changelog

## 2.8.3

- Android: the diary can no longer vanish on its own. It used to live only in the storage of Android's built-in browser, which can be wiped without asking. It now lives in the app's own database, and the two copies repair each other every time the app opens. Your diary moves over when you update.
- The daily copy in Documents/Ciba is never replaced by a diary that has lost entries: the fuller copy stays, and the new one is saved next to it.
- Reinstalled the app? On the first screen tap “I’ve used Ciba before”, then “Restore my diary”: it opens the folder with your daily copies.

## 2.8.2

- Security: when a link asks to connect Ciba to a computer, it now shows every address the diary could go to, in full. The question also stays there if you change screen.
- With your own chat: if sharing the message failed, you can still paste the answer. Tapping Try again twice no longer shares it twice.
- Settings: turning “One thing at a time” back on also brings back “What fits at lunch and dinner”, unless you turned that one off yourself.

## 2.8.1

- Security: a link that connects Ciba to a computer now asks first, and says which computer. Before, opening one was enough to share the diary with it.
- With your own chat: Try again works, and goes to the chat you chose. A correction made from inside a meal has its Paste button there too.
- When you add the last missing detail in Settings, you can use the suggested target with one tap. Before, it was shown but never applied.
- Correcting the values of a food also updates the margin of the meals it is in.
- A photo you remove before sending is really deleted.

## 2.8.0

- “What fits at lunch and dinner” now follows your goal: if you are losing weight it never suggests a dish that takes you over, if you are gaining it skips the ones that are too small. You can turn it off in Settings, Suggestions and features.
- In English, wholemeal bread and wholemeal pasta are no longer counted as the same food.
- The Diary is fully translated.

## 2.7.0

First public release.

- Log meals in one line, by voice, photo, barcode or nutrition label; or paste the answer from ChatGPT, Gemini, Claude, Grok or Meta AI, with no API key.
- Every estimate shows its margin of error, on calories, macronutrients, vitamins and minerals, and you can drag it. Whoever estimates the meal gives each nutrient its own range.
- A starting target, offered as advice and corrected by your own data. Three ways to get it: quick, detailed (work, steps and sport) or your own numbers. It uses the 2023 DRI energy equations from the US National Academies and shows how far off they can be.
- Trends by week, month, three months or year: totals against your targets, average per day in every column, and how much single days swing around the average. Only complete days count.
- Optional shopping list by aisle. “What should I buy?” writes a prompt from your diary: how much of each food you use in a week, what you bought and at what price, what is at home or probably finished. A model answers with a list, not a menu, and one tap puts it in the app.
- Use a provider for some things and your chat for others: meals, receipts, shopping and questions each have their own choice, and you can switch just once.
- Allergies: tap the common ones or write your own, at the start or later. They are never suggested, and you get a warning when they show up in a meal.
- Export your data for analysis: 7, 30, 90 days or everything, saved as a file or copied, with weekly averages, margins and the fields explained.
- Steps, sleep and heart rate from Health Connect.
- Meal reminders that stay silent when the meal is already there.
- A careful notice, with helplines by country, when completed days show very little food for most of a week, or very large amounts again and again.
- One question at the start about eating disorders. It is a notice, with helplines: the answer is not saved and changes nothing in the app.
- Unlikely heights and weights are checked with you. When the weight is already low, “lose weight” is not offered; when it is dangerously low, Ciba gives no numbers and points to a doctor.
- Targets for carbs, fat and fibre too, which follow the day’s energy, plus reference values for vitamins and minerals.
- A declared allergen always warns, whatever the product name says. Lactose-free milk still counts as milk.
- English, Italian, Spanish, German and French.
