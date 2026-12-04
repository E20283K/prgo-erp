# 1-bosqich: operatsiya faktini qog'oz (Ish pasporti) bo'yicha kiritish

Operatorlar real vaqtda terminalga kiritishi hozircha qiyin. 1-bosqichda faktni operator Ish pasportiga
yozadi, sex masteri yoki menejer tizimga kiritadi. Operator terminali o'chirilmaydi — 2-bosqichda qaytadi.

Maqsad: qog'ozbozlikni ko'paytirmaslik — yangi qog'oz yo'q, qayta terish minimal.

## Qarorlar

| # | Qaror |
|---|---|
| 1 | Qog'oz bitta: mavjud Ish pasporti, 2-sahifa (`doc-service/app/generators/job_ticket.py`). Yangi smena varaqasi chiqarilmaydi. |
| 2 | Pasportdagi har smena — alohida qator. Ikkinchi smena bo'sh qatorga operatsiya nomini yozadi. |
| 3 | Operator yozadi: Kirish, Priladka, Brak, Operator; Boshlash/Tugash ixtiyoriy. Master Imzo ustuniga imzo qo'yadi. |
| 4 | Faktni **menejer** yoki **sex masteri** kiritadi, har kuni smena oxirida. |
| 5 | Master sexdagi umumiy kompyuterda **terminal PIN** bilan kiradi va faqat "Pasport fakti" oynasini ko'radi. |
| 6 | Fakt **smena sanasi** bilan yoziladi (kiritilgan kun emas) — kechikish hisobot va sdelniy haqni buzmaydi. |
| 7 | Operatsiyani **menejer yopadi**: jami chiqish rejaga yetganda "Yakunlandi" katagi avto belgilanadi, olib tashlash mumkin. |
| 8 | Material: fakt kiritilganda sarf **qoralamasi** tayyorlanadi, **omborchi tasdiqlaydi** — shundan keyin qoldiq o'zgaradi. |

## Mavjud asos (qayta yozilmaydi)

- `work_order_events` (`db/schema/production.ts`) — smena jurnali: `opId`, `occurredAt`, `shift`, `grossInput`,
  `makeReadyQty`, `defectQty`, `goodOutput`, `employeeId`, `createdBy`. Pasportning bir qatori = bitta `Run` yozuvi.
- `saveWorkOrderEvent` → `syncStepFromJournal` operatsiyaning `completedQty`sini yig'adi,
  `syncPieceworkFromJournal` sdelniy haqni yozadi (`lib/server/workOrderEventService.ts`).
- Material oqimi Reja → Band → Sexda → Yakunlangan, `closeWorkOrderMaterials`
  (`lib/server/workOrderMaterialService.ts`).
- Terminal PIN: `identifyOperator` / `verifyOperatorToken` (`lib/server/terminalIdentityService.ts`).

## Qilinadigan ishlar

1. **Manba belgisi.** `work_order_events`ga `entry_source` (`terminal` | `paper`). Jurnalda "Qog'oz" belgisi;
   operator ustunida haqiqiy operator, kirituvchi alohida.
2. **"Pasport fakti" oynasi.** Smena jurnali sarlavhasida "Pasportdan kiritish" tugmasi + shtrix-kod skaneri.
   Tepada Sana va Smena bir marta; jadval qog'oz tartibida: Operatsiya, Reja, Kirish, Priladka, Brak, Chiqish,
   Vaqt, Operator, Yakunlandi. Kirish = oldingi operatsiyaning chiqishi, Chiqish = Kirish − Priladka − Brak
   (kulrang, ustidan yozsa bo'ladi; farq sariq bilan). "+ Smena qatori". Bitta Saqlash — barcha qatorlar
   bitta tranzaksiyada jurnalga.
3. **Yopish.** "Yakunlandi" katagi operatsiya holatini `Finished` qiladi.
4. **Vaqtsiz KPI.** Vaqt kiritilmagan bo'lsa Tezlik va OEE "—"; tannarx reja me'yori bo'yicha.
5. **Material qoralamasi.** 1-operatsiyaning jami Kirishi → haqiqiy sarf (rulon: metr × eni → m²).
   Qoralama holati; omborchi ro'yxatida "Tasdiqlash kutilmoqda"; tasdiq `closeWorkOrderMaterials`ni chaqiradi.
6. **"Fakt kiritish" huquqi.** Modul darajasidagi `production.edit`dan tor: faqat pasport faktini yozish va
   o'z qatorini tuzatish (`lib/writeAccess.ts`).
7. **Master kiosk rejimi.** PIN bilan identifikatsiya stanokka bog'lanmagan holda (hozir `machineId` majburiy);
   tokendagi xodimda "Fakt kiritish" huquqi bo'lishi shart. Kiosk faqat "Pasport fakti" oynasini ochadi.
   Eslatma: kiosk kompyuterining o'z hisobi `production` huquqiga ega — kiosk interfeysi boshqa ekranlarni
   yopishi kerak.
8. **"Kiritilmagan" ro'yxati.** Bugun ishlangan, lekin fakti kiritilmagan buyurtmalar menejer panelida;
   buyurtma kartochkasida "Fakt: 03.12, 2-smena".

## Holat

- Bajarildi: 1 (`entry_source`, migratsiya 0037), 2 (`PaperFactDialog`, "Texnologik zanjir" sarlavhasidagi tugma), 3, 4.
  Qog'oz qatori "ish boshlandi" yozuvini yaratmaydi — jonli soat ishlamasligi uchun; Boshlash/Tugash
  berilsa, qatorning `run_minutes` maydoniga yoziladi va Tezlik/OEE/fakt vaqt shundan hisoblanadi.
- Qoldi: 5 (material qoralamasi), 6 (huquq), 7 (kiosk), 8 ("Kiritilmagan" ro'yxati), shtrix-kod skaneri.

## 2-bosqichga o'tish

Terminal va qog'oz bir jurnalga yozadi, `entry_source` ularni ajratadi — ma'lumot ko'chirilmaydi.
Kiosk kompyuteri operator terminaliga aylanadi.
