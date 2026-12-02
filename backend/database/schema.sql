-- FarmWater 360: Supabase PostgreSQL + PostGIS schema
-- Run once in Supabase > SQL Editor, then point DATABASE_URL at the project.
-- (Locally the backend creates the same tables in SQLite automatically.)

create extension if not exists postgis;

create table if not exists users (
  id               serial primary key,
  name             varchar(120) not null,
  phone            varchar(20)  not null unique,
  pin_hash         varchar(200) not null,
  district         varchar(80),
  village          varchar(120),
  language         varchar(5)   not null default 'ta',
  reminder_channel varchar(10)  not null default 'app',
  lat double precision,
  lng double precision,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);

create table if not exists auth_tokens (
  token_hash varchar(64) primary key,
  user_id    integer not null references users(id) on delete cascade,
  created_at timestamp not null default now()
);

create table if not exists farms (
  id         serial primary key,
  user_id    integer not null references users(id) on delete cascade,
  name       varchar(120) not null,
  lat double precision,
  lng double precision,
  location   geometry(Point, 4326) generated always as (
               case when lat is not null and lng is not null then ST_SetSRID(ST_MakePoint(lng, lat), 4326) end
             ) stored,
  created_at timestamp not null default now()
);

create table if not exists fields (
  id               serial primary key,
  user_id          integer not null references users(id) on delete cascade,
  farm_id          integer references farms(id) on delete set null,
  client_id        varchar(64),
  name             varchar(120) not null,
  area_acres       double precision not null check (area_acres > 0),
  boundary_geojson json,
  -- PostGIS geometry derived from the GeoJSON the app sends (spatial queries / area checks)
  boundary         geometry(Polygon, 4326) generated always as (
                     case when boundary_geojson is not null
                          then ST_SetSRID(ST_GeomFromGeoJSON(boundary_geojson::text), 4326) end
                   ) stored,
  soil_id          varchar(30) not null,
  lat double precision,
  lng double precision,
  pump_lpm         double precision,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now(),
  unique (user_id, client_id)
);
create index if not exists fields_boundary_gix on fields using gist (boundary);

create table if not exists field_crops (
  id            serial primary key,
  field_id      integer not null references fields(id) on delete cascade,
  crop_id       varchar(30) not null,
  variety       varchar(80),
  planting_date varchar(10),
  stage_id      varchar(30) not null,
  method_id     varchar(20) not null,
  active        boolean not null default true,
  created_at    timestamp not null default now()
);

create table if not exists irrigation_plans (
  id           serial primary key,
  field_id     integer not null references fields(id) on delete cascade,
  decision     varchar(12) not null,
  water_litres double precision not null,
  duration_min integer not null,
  scheduled_at timestamp,
  details      json,
  created_at   timestamp not null default now()
);

create table if not exists irrigation_sessions (
  id               serial primary key,
  user_id          integer not null references users(id) on delete cascade,
  field_id         integer not null references fields(id) on delete cascade,
  client_id        varchar(64),
  status           varchar(12) not null default 'running',
  started_at       timestamp not null,
  planned_end      timestamp not null,
  ended_at         timestamp,
  planned_minutes  integer not null,
  estimated_litres double precision,
  reminder_sent    boolean not null default false,
  completed_via    varchar(10),
  updated_at       timestamp not null default now(),
  unique (user_id, client_id)
);
create index if not exists sessions_due_idx on irrigation_sessions (status, planned_end);

create table if not exists weather (
  id            serial primary key,
  field_id      integer not null references fields(id) on delete cascade,
  temperature_c double precision,
  rainfall_mm   double precision,
  forecast      json,
  fetched_at    timestamp not null default now()
);

create table if not exists family_members (
  id         serial primary key,
  user_id    integer not null references users(id) on delete cascade,
  client_id  varchar(64),
  name       varchar(120) not null,
  relation   varchar(40),
  phone      varchar(20) not null,
  channel    varchar(10) not null default 'app',
  language   varchar(5)  not null default 'ta',
  created_at timestamp not null default now(),
  unique (user_id, client_id)
);

create table if not exists notifications (
  id               serial primary key,
  user_id          integer not null references users(id) on delete cascade,
  family_member_id integer references family_members(id) on delete set null,
  kind             varchar(30) not null,
  device_id        varchar(64),
  title            varchar(200) not null,
  message          text not null,
  status           varchar(12) not null default 'queued',
  created_at       timestamp not null default now()
);

create table if not exists sms_messages (
  id               serial primary key,
  user_id          integer not null references users(id) on delete cascade,
  family_member_id integer references family_members(id) on delete set null,
  session_id       integer references irrigation_sessions(id) on delete set null,
  phone            varchar(20) not null,
  kind             varchar(30) not null,
  body             text not null,
  status           varchar(12) not null default 'queued',
  provider         varchar(12) not null,
  provider_ref     varchar(64),
  error            text,
  created_at       timestamp not null default now(),
  sent_at          timestamp
);
create index if not exists sms_queue_idx on sms_messages (status);

create table if not exists assistant_messages (
  id         serial primary key,
  user_id    integer not null references users(id) on delete cascade,
  language   varchar(5) not null,
  question   text not null,
  answer     text not null,
  status     varchar(12) not null default 'ok',
  created_at timestamp not null default now()
);
create index if not exists assistant_user_day_idx on assistant_messages (user_id, created_at);

create table if not exists ivr_calls (
  id               varchar(36) primary key,
  user_id          integer not null references users(id) on delete cascade,
  family_member_id integer references family_members(id) on delete set null,
  session_id       integer references irrigation_sessions(id) on delete set null,
  phone            varchar(20) not null,
  language         varchar(5)  not null,
  purpose          varchar(20) not null default 'motor_off',
  scheduled_time   timestamp not null default now(),
  call_status      varchar(20) not null default 'scheduled',
  provider         varchar(12) not null,
  provider_ref     varchar(64),
  response         varchar(16),
  script           text,
  error            text,
  created_at       timestamp not null default now(),
  updated_at       timestamp not null default now()
);
create index if not exists ivr_due_idx on ivr_calls (call_status, scheduled_time);
