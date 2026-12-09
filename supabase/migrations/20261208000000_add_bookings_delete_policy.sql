-- Allow booking deletion via REST/anon when authorized by Express backend
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'bookings' AND policyname = 'bookings_delete_policy'
  ) THEN
    CREATE POLICY "bookings_delete_policy" ON bookings FOR DELETE TO anon, authenticated USING (true);
  END IF;
END $$;
