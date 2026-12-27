CREATE TABLE shops (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code         text NOT NULL UNIQUE,
  name         text NOT NULL,
  minutes_each integer NOT NULL CHECK (minutes_each BETWEEN 1 AND 240),
  alert_ahead  integer NOT NULL CHECK (alert_ahead BETWEEN 1 AND 20),
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE members (
  id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email   text NOT NULL UNIQUE,
  shop_id uuid REFERENCES shops (id) ON DELETE CASCADE,
  role    text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'staff'))
);

-- Only hashes are stored. Someone who steals this table still cannot sign in.
CREATE TABLE login_codes (
  email      text PRIMARY KEY,
  code_hash  text NOT NULL,
  attempts   integer NOT NULL DEFAULT 0,
  sent_at    timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  member_id  uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE days (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id   uuid NOT NULL REFERENCES shops (id) ON DELETE CASCADE,
  status    text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paused', 'closed')),
  note      text,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);

-- A shop can have only one queue that is not closed.
CREATE UNIQUE INDEX days_one_active ON days (shop_id) WHERE status <> 'closed';

CREATE TABLE tickets (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day_id       uuid NOT NULL REFERENCES days (id) ON DELETE CASCADE,
  secret_hash  text NOT NULL UNIQUE,
  number       integer NOT NULL,
  name         text NOT NULL,
  state        text NOT NULL DEFAULT 'waiting'
               CHECK (state IN ('waiting', 'serving', 'done', 'missed', 'left')),
  position     integer NOT NULL,
  joined_at    timestamptz NOT NULL,
  called_at    timestamptz,
  ended_at     timestamptz,
  push         jsonb,
  email        text,
  alerted_soon boolean NOT NULL DEFAULT false,
  alerted_now  boolean NOT NULL DEFAULT false,
  UNIQUE (day_id, number)
);

-- The database itself refuses to serve two people at once.
CREATE UNIQUE INDEX tickets_one_serving ON tickets (day_id) WHERE state = 'serving';
