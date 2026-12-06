create table if not exists enquiries (
  id bigint generated always as identity primary key,
  full_name text not null,
  phone text not null,
  email text not null,
  lesson_type text not null check (lesson_type in ('manual', 'automatic')),
  experience text not null check (experience in ('none', 'a-little', 'some', 'licensed')),
  schedule text not null check (schedule in ('weekday-morning', 'weekday-afternoon', 'weekday-evening', 'weekend', 'flexible')),
  message text check (message is null or char_length(message) <= 1000),
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists enquiries_created_at_idx on enquiries (created_at desc);
create index if not exists enquiries_status_idx on enquiries (status);
create index if not exists enquiries_lesson_type_idx on enquiries (lesson_type);

create table if not exists admin_users (
  id bigint generated always as identity primary key,
  email text not null unique,
  name text not null default 'Administrator',
  password_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists admin_sessions (
  id bigint generated always as identity primary key,
  admin_id bigint not null references admin_users(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now()
);

create index if not exists admin_sessions_admin_id_idx on admin_sessions (admin_id);
create index if not exists admin_sessions_expires_at_idx on admin_sessions (expires_at);

create table if not exists admin_login_attempts (
  id bigint generated always as identity primary key,
  attempt_key text not null,
  created_at timestamptz not null default now()
);

create index if not exists admin_login_attempts_key_idx on admin_login_attempts (attempt_key, created_at desc);

comment on table enquiries is 'Customer enquiries from the Swift Lane Driving website.';
comment on table admin_users is 'Administrator accounts. Accounts are provisioned only by the create-admin script.';
comment on table admin_sessions is 'Server-side administrator sessions. Only SHA-256 token hashes are stored.';
comment on table admin_login_attempts is 'Short-lived login throttling records.';
