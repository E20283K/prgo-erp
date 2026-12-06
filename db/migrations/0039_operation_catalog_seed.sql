-- Standart operatsiyalar katalogi (PRINTGOO): uskuna belgilanmaydi, sdelka 0.
-- Uskuna va narxni foydalanuvchi keyin kiritadi; bor kodlarga tegilmaydi.
INSERT INTO "work_rates" ("company_id", "code", "name", "department", "unit", "unit_divisor")
SELECT c."id", v."code", v."name", v."department", v."unit", 1000
FROM "companies" c
CROSS JOIN (VALUES
  ('KES-01', 'Formatga kesish', 'Offset bosma sexi', '1,000 sheets'),
  ('KES-02', 'Yakuniy kesish', 'Post-press va qayta ishlash', '1,000 sheets'),
  ('BOS-01', 'Ofset bosma 1 rang', 'Offset bosma sexi', '1,000 impressions'),
  ('BOS-02', 'Ofset bosma 2 rang', 'Offset bosma sexi', '1,000 impressions'),
  ('LAM-01', 'Laminatsiya 1 tomon', 'Post-press va qayta ishlash', '1,000 sheets'),
  ('LAM-02', 'Laminatsiya 2 tomon', 'Post-press va qayta ishlash', '1,000 sheets'),
  ('LAK-01', 'UV lak to''liq', 'Post-press va qayta ishlash', '1,000 sheets'),
  ('LAK-02', 'UV lak selektiv', 'Post-press va qayta ishlash', '1,000 sheets'),
  ('FOL-01', 'Folga bosish', 'Post-press va qayta ishlash', '1,000 strokes'),
  ('FOL-02', 'Konguriv', 'Post-press va qayta ishlash', '1,000 strokes'),
  ('KAS-01', 'Kashirovka', 'Post-press va qayta ishlash', '1,000 glue passes'),
  ('SHT-01', 'Shtanslash', 'Post-press va qayta ishlash', '1,000 strokes'),
  ('SHT-02', 'Big', 'Post-press va qayta ishlash', '1,000 strokes'),
  ('SHT-03', 'Perforatsiya', 'Post-press va qayta ishlash', '1,000 strokes'),
  ('SHT-04', 'Raqamlash', 'Post-press va qayta ishlash', '1,000 strokes'),
  ('QOL-01', 'Oblomka', 'Post-press va qayta ishlash', '1,000 sheets'),
  ('QOL-02', 'Qo''lda yelimlash', 'Post-press va qayta ishlash', '1,000 finished pcs'),
  ('QOL-03', 'Yig''ish', 'Post-press va qayta ishlash', '1,000 finished pcs'),
  ('QOL-04', 'Qadoqlash', 'Post-press va qayta ishlash', '1,000 finished pcs')
) AS v("code", "name", "department", "unit")
WHERE c."code" = 'PRINTGOO'
ON CONFLICT ("company_id", "code") DO NOTHING;
