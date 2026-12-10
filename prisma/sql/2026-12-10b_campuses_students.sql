-- Campus management, assessment sharing by campus, and the student registry.
-- Apply AFTER 2026-12-10_staff_access.sql with:
--   npx prisma db execute --file prisma/sql/2026-12-10b_campuses_students.sql
-- Only adds tables and columns. Do not use `prisma db push` on this database
-- (it would drop "temp_images").

CREATE TABLE IF NOT EXISTS "campuses" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL DEFAULT '',
  "city" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'Active',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "campuses_name_key" ON "campuses"("name");

CREATE TABLE IF NOT EXISTS "students" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL REFERENCES "campuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "studentId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "grade" TEXT NOT NULL,
  "section" TEXT NOT NULL,
  "parentName" TEXT NOT NULL DEFAULT '',
  "parentPhone" TEXT NOT NULL DEFAULT '',
  "email" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'Active',
  "addedBy" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "students_campusId_studentId_key" ON "students"("campusId", "studentId");
CREATE INDEX IF NOT EXISTS "students_campusId_grade_section_idx" ON "students"("campusId", "grade", "section");

ALTER TABLE "teachers" ADD COLUMN IF NOT EXISTS "campusId" TEXT REFERENCES "campuses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX IF NOT EXISTS "teachers_campusId_idx" ON "teachers"("campusId");

ALTER TABLE "assessments" ADD COLUMN IF NOT EXISTS "campusIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "recruitment_assessments" ADD COLUMN IF NOT EXISTS "campusIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "director_assessments" ADD COLUMN IF NOT EXISTS "campusIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- The 41 schools that used to be written into the page code.
INSERT INTO "campuses" ("id", "name", "city") VALUES
  (gen_random_uuid()::text, 'ACHARIYA ARTS AND SCIENCE COLLEGE (AASC) - VILLIANUR, PUDUCHERRY', 'Villianur, Puducherry'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) ADYAR - ADYAR, CHENNAI', 'Adyar, Chennai'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) ALPKM - ALAPAKKAM, CHENNAI', 'Alapakkam, Chennai'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) KKN - KK NAGAR, CHENNAI', 'KK Nagar, Chennai'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM)-TT PP - THENGATHITTU, PUDUCHERRY', 'Thengathittu, Puducherry'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) KP - KALAPET, PUDUCHERRY', 'Kalapet, Puducherry'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) MVL CHENNAI - MADURAVOYAL, CHENNAI', 'Maduravoyal, Chennai'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) - NOLAMBUR', 'Nolambur'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) PBN - PADMANAB NAGAR', 'Padmanab Nagar'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) RKN - RK NAGAR', 'RK Nagar'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) SGM - SALIGRAMAM, CHENNAI', 'Saligramam, Chennai'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) THIRU NAGAR - THIRUNAGAR', 'Thirunagar'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) TRICHY - TRICHY', 'Trichy'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) VGM - VIRUGAMBAKKAM, CHENNAI', 'Virugambakkam, Chennai'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) VN - VENKATA NAGAR', 'Venkata Nagar'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) VVK - VALASARAVAKKAM, CHENNAI', 'Valasaravakkam, Chennai'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM)-GM - GORIMEDU', 'Gorimedu'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM)-LP - LAWSPET, PUDUCHERRY', 'Lawspet, Puducherry'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM)-MLP - MUTHIALPET, PUDUCHERRY', 'Muthialpet, Puducherry'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM)-TT - THENGATHITTU, PUDUCHERRY', 'Thengathittu, Puducherry'),
  (gen_random_uuid()::text, 'ACHARIYA CENTRE FOR EXCELLENCE IN TEACHING (ACET) - VILLIANUR, PUDUCHERRY', 'Villianur, Puducherry'),
  (gen_random_uuid()::text, 'AKLAVYA INTERNATIONAL SCHOOL - THENGAITITTU, PUDUCHERRY', 'Thengaitittu, Puducherry'),
  (gen_random_uuid()::text, 'ANUGRAHA TOWNSHIP MANDIR (TKM) - THAVALAKUPPAM, PUDUCHERRY', 'Thavalakuppam, Puducherry'),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM) - ALAPAKKAM, CHENNAI', 'Alapakkam, Chennai'),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM) - KKL - KARAIKAL', 'Karaikal'),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM) - TRICHY - TRICHY', 'Trichy'),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM) - WESTERN GHATS INTERNATIONAL - ETTIMADAI, COIMBATORE', 'Ettimadai, Coimbatore'),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM) ERODE - ERODE', 'Erode'),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM) ERODE - FEEDER CENTER - ERODE', 'Erode'),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM) ERODE - PERUNDURAI CENTER - ERODE', 'Erode'),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM)-HSC', ''),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM)-MKM - MOOLAKULAM, PUDUCHERRY', 'Moolakulam, Puducherry'),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM)-MP - MUTHIRAYARPALAYAM, PUDUCHERRY', 'Muthirayarpalayam, Puducherry'),
  (gen_random_uuid()::text, 'AKLAVYA RP - REDDIARPALAYAM, PUDUCHERRY', 'Reddiarpalayam, Puducherry'),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM)-TKM - THAVALAKUPPAM, PUDUCHERRY', 'Thavalakuppam, Puducherry'),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM)-VL (9 to 12) - VILLIANUR, PUDUCHERRY', 'Villianur, Puducherry'),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM)-VL (1 to 8) - VILLIANUR, PUDUCHERRY', 'Villianur, Puducherry'),
  (gen_random_uuid()::text, 'ACHARIYA SIKHA THIRUMANDIRAM (ASTHM) - PATHUKANNU', 'Pathukannu'),
  (gen_random_uuid()::text, 'SRI SAMPOORNA VIDYALAYAM (SSV)-VL - VILLIANUR, PUDUCHERRY', 'Villianur, Puducherry'),
  (gen_random_uuid()::text, 'ACHARIYA BALA SIKSHA MANDIR (ABSM) - TINDIVANAM', 'Tindivanam'),
  (gen_random_uuid()::text, 'ACHARIYA SIKSHA MANDIR (ASM) - VILLUPURAM', 'Villupuram')
ON CONFLICT ("name") DO NOTHING;

-- Link staff whose branch is already an exact campus name. The rest are listed
-- on the Campus Management page, where the director can match them.
UPDATE "teachers" t SET "campusId" = c."id", "branch" = c."name"
FROM "campuses" c
WHERE t."campusId" IS NULL AND lower(trim(t."branch")) = lower(c."name");
