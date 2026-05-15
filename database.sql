-- =============================================
-- E-Learning Platform — Database Schema
-- Supabase SQL Editor-де осы кодты орындаңыз
-- =============================================

-- 1. Users table
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  role TEXT DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Lectures table
CREATE TABLE IF NOT EXISTS lectures (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT,
  file_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Practicals table
CREATE TABLE IF NOT EXISTS practicals (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  file_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. Tests table
CREATE TABLE IF NOT EXISTS tests (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  questions JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 5. Results table
CREATE TABLE IF NOT EXISTS results (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  test_id BIGINT REFERENCES tests(id) ON DELETE CASCADE,
  score INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- RLS (Row Level Security) Policies
-- =============================================

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE lectures ENABLE ROW LEVEL SECURITY;
ALTER TABLE practicals ENABLE ROW LEVEL SECURITY;
ALTER TABLE tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE results ENABLE ROW LEVEL SECURITY;

-- Users: everyone can read, only self can insert
CREATE POLICY "Users: read all" ON users FOR SELECT USING (true);
CREATE POLICY "Users: insert own" ON users FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users: update by admin" ON users FOR UPDATE USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Users: delete by admin" ON users FOR DELETE USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);

-- Lectures: everyone reads, admin manages
CREATE POLICY "Lectures: read all" ON lectures FOR SELECT USING (true);
CREATE POLICY "Lectures: insert by admin" ON lectures FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Lectures: update by admin" ON lectures FOR UPDATE USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Lectures: delete by admin" ON lectures FOR DELETE USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);

-- Practicals: everyone reads, admin manages
CREATE POLICY "Practicals: read all" ON practicals FOR SELECT USING (true);
CREATE POLICY "Practicals: insert by admin" ON practicals FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Practicals: update by admin" ON practicals FOR UPDATE USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Practicals: delete by admin" ON practicals FOR DELETE USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);

-- Tests: everyone reads, admin manages
CREATE POLICY "Tests: read all" ON tests FOR SELECT USING (true);
CREATE POLICY "Tests: insert by admin" ON tests FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Tests: update by admin" ON tests FOR UPDATE USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Tests: delete by admin" ON tests FOR DELETE USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);

-- Results: everyone reads (needed for Leaderboard), user inserts own
CREATE POLICY "Results: read all" ON results FOR SELECT USING (true);
CREATE POLICY "Results: insert own" ON results FOR INSERT WITH CHECK (auth.uid() = user_id);

-- 6. Lecture Completions
CREATE TABLE IF NOT EXISTS lecture_completions (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  lecture_id BIGINT REFERENCES lectures(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, lecture_id)
);
ALTER TABLE lecture_completions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "LecComp: read all" ON lecture_completions FOR SELECT USING (true);
CREATE POLICY "LecComp: insert own" ON lecture_completions FOR INSERT WITH CHECK (auth.uid() = user_id);

-- 7. Practical Completions (Homework submissions)
DROP TABLE IF EXISTS practical_completions;
CREATE TABLE practical_completions (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  practical_id BIGINT REFERENCES practicals(id) ON DELETE CASCADE,
  file_url TEXT,
  grade INT,
  feedback TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'graded')),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, practical_id)
);
ALTER TABLE practical_completions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "PracComp: read all" ON practical_completions FOR SELECT USING (true);
CREATE POLICY "PracComp: insert own" ON practical_completions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "PracComp: admin update" ON practical_completions FOR UPDATE USING (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);

-- 8. Global Notifications
CREATE TABLE IF NOT EXISTS global_notifications (
  id BIGSERIAL PRIMARY KEY,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE global_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Global Notifs: read all" ON global_notifications FOR SELECT USING (true);
CREATE POLICY "Global Notifs: insert by admin" ON global_notifications FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
);
