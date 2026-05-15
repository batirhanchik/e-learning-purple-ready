const supabaseUrl = 'https://amauoklwhzjswbwizocf.supabase.co';

const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFtYXVva2x3aHpqc3did2l6b2NmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg0MjYyOTgsImV4cCI6MjA5NDAwMjI5OH0.jQoXaOFSrc28NCISrHe6PfUsS-1-8-N7rQsp2FE98WY';

window.sb = supabase.createClient(supabaseUrl, supabaseKey);