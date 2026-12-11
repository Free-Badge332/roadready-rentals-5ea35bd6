-- ============================================================================
-- FaydaRent: DEVELOPMENT DEMO SEED SCRIPT (DEV ONLY)
-- ============================================================================
-- WARNING: THIS SCRIPT IS STRICTLY FOR ISOLATED DEVELOPMENT / TESTING ENVIRONMENTS!
-- Contains pre-configured demo user accounts with known, fixed development passwords:
--   - admin@renta.demo  / Admin123!  (Role: admin)
--   - owner@renta.demo  / Owner123!  (Role: owner)
--   - renter@renta.demo / Renter123! (Role: renter)
--
-- CRITICAL SECURITY NOTICE:
-- NEVER execute this script against a Production or Staging database!
-- This script must only be run manually and intentionally by an authorized developer.
-- ============================================================================

DO $$
DECLARE d record;
BEGIN
  FOR d IN SELECT * FROM (VALUES
    ('a0000000-0000-4000-8000-000000000001'::uuid, 'admin@renta.demo',  'Admin123!',  'Demo Admin',  'renter'),
    ('a0000000-0000-4000-8000-000000000002'::uuid, 'owner@renta.demo',  'Owner123!',  'Demo Owner',  'owner'),
    ('a0000000-0000-4000-8000-000000000003'::uuid, 'renter@renta.demo', 'Renter123!', 'Demo Renter', 'renter')
  ) AS v(id, email, pw, name, role)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = d.email) THEN
      INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
      VALUES ('00000000-0000-0000-0000-000000000000', d.id, 'authenticated', 'authenticated', d.email,
        extensions.crypt(d.pw, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('full_name', d.name, 'role', d.role), now(), now(),
        '', '', '', '', '', '', '', '');
      INSERT INTO auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      VALUES (gen_random_uuid(), d.id, d.id::text,
        jsonb_build_object('sub', d.id::text, 'email', d.email, 'email_verified', true),
        'email', now(), now(), now());
    END IF;
  END LOOP;
END $$;

INSERT INTO public.user_roles(user_id, role)
SELECT id, 'admin'::public.app_role FROM auth.users WHERE email = 'admin@renta.demo'
ON CONFLICT DO NOTHING;

UPDATE public.profiles 
SET verified = true, verification_status = 'verified' 
WHERE id IN (SELECT id FROM auth.users WHERE email = 'owner@renta.demo');

-- Idempotent listing insertion: guarded by NOT EXISTS to prevent duplicates on repeated execution
INSERT INTO public.listings (
  owner_id, kind, category, title, description, neighborhood, price, price_unit,
  bedrooms, bathrooms, size_sqm, furnishing, amenities, images, owner_name, owner_verified,
  status, make, model, year, seats, with_operator
)
SELECT 
  u.id, v.kind, v.category, v.title, v.description, v.neighborhood, v.price, v.price_unit,
  v.bedrooms, v.bathrooms, v.size_sqm, v.furnishing, v.amenities, v.images, 'Demo Owner', true,
  'approved', v.make, v.model, v.year, v.seats, v.op
FROM auth.users u, (VALUES
  ('property','apartment','Bright 2-bedroom apartment in Bole','Modern apartment close to cafes and the airport.','Bole',35000,'month',2,2,95,'furnished','{Parking,Wi-Fi,Elevator}'::text[],'{p1,p2}'::text[],NULL,NULL,NULL::int,NULL::int,false),
  ('property','house','Family G+1 house in CMC','Spacious house with garden and secure compound.','CMC',60000,'month',4,3,220,'semi-furnished','{Parking,Garden,"Security guard"}'::text[],'{p3,hero}'::text[],NULL,NULL,NULL,NULL,false),
  ('property','room','Private room in shared flat, Sarbet','Quiet room with shared kitchen, ideal for students.','Sarbet',8000,'month',1,1,18,'furnished','{Wi-Fi,"Water tank"}'::text[],'{p2}'::text[],NULL,NULL,NULL,NULL,false),
  ('property','commercial','Ground-floor shop in Kazanchis','Street-facing shop space with storage room.','Kazanchis',45000,'month',0,1,60,'unfurnished','{Parking,"Security guard"}'::text[],'{hero}'::text[],NULL,NULL,NULL,NULL,false),
  ('property','furnished','Furnished studio near Summit','Move-in ready studio for short or long stays.','Summit',25000,'month',1,1,40,'furnished','{Wi-Fi,Generator,Balcony}'::text[],'{p1}'::text[],NULL,NULL,NULL,NULL,false),
  ('property','apartment','3-bedroom condo in Ayat','Family condo with elevator and parking.','Ayat',28000,'month',3,2,110,'unfurnished','{Parking,Elevator}'::text[],'{p3}'::text[],NULL,NULL,NULL,NULL,false),
  ('vehicle','car','Toyota Corolla — economy sedan','Fuel-efficient sedan for city driving.','Old Airport',2500,'day',0,0,NULL,NULL,'{"Air conditioning",Bluetooth}'::text[],'{v-suv}'::text[],'Toyota','Corolla',2019,5,false),
  ('vehicle','suv','Toyota Land Cruiser with driver','Comfortable 4x4 for city or countryside trips.','Kazanchis',6500,'day',0,0,NULL,NULL,'{"Driver included",GPS}'::text[],'{v-suv}'::text[],'Toyota','Land Cruiser',2020,7,true),
  ('vehicle','truck','Isuzu FSR cargo truck','Cargo truck for moving and deliveries.','Gerji',7000,'day',0,0,NULL,NULL,'{"Driver included"}'::text[],'{v-van}'::text[],'Isuzu','FSR',2017,3,true),
  ('vehicle','van','Toyota Hiace minibus','Group transfers up to 14 passengers.','Megenagna',4500,'day',0,0,NULL,NULL,'{"Air conditioning","Driver included"}'::text[],'{v-van}'::text[],'Toyota','Hiace',2018,14,true),
  ('equipment','construction','CAT 320 excavator with operator','Excavator for site works, operator included.','Piassa',18000,'day',0,0,NULL,NULL,'{"Operator included",Transport}'::text[],'{e-excavator}'::text[],'CAT','320',2016,NULL,true),
  ('equipment','power','50 kVA diesel generator','Reliable backup power for events and sites.','Gerji',4000,'day',0,0,NULL,NULL,'{Delivery}'::text[],'{e-generator}'::text[],NULL,NULL,NULL,NULL,false)
) AS v(kind, category, title, description, neighborhood, price, price_unit, bedrooms, bathrooms, size_sqm, furnishing, amenities, images, make, model, year, seats, op)
WHERE u.email = 'owner@renta.demo'
  AND NOT EXISTS (
    SELECT 1 FROM public.listings l 
    WHERE l.owner_id = u.id AND l.title = v.title
  );
