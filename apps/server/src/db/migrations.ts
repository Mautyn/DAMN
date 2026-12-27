export interface Migration {
  name: string;
  sql: string;
}

/**
 * Applied in order, each one exactly once. Never edit a migration that has been merged: add a new
 * one. A failed deployment restores the previous image but not the previous schema, so a migration
 * must leave the database usable by the version before it (add first, remove in a later release).
 */
export const migrations: readonly Migration[] = [
  {
    name: '001-accounts-characters-items',
    sql: `
      CREATE TABLE accounts (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        email text NOT NULL,
        nickname text NOT NULL,
        password_hash text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX accounts_email_key ON accounts (lower(email));
      CREATE UNIQUE INDEX accounts_nickname_key ON accounts (lower(nickname));

      -- Only a hash of the login token is stored, so a leaked database gives no sessions away.
      CREATE TABLE sessions (
        token_hash bytea PRIMARY KEY,
        account_id integer NOT NULL REFERENCES accounts ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL
      );
      CREATE INDEX sessions_account_id_idx ON sessions (account_id);

      CREATE TABLE characters (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        account_id integer NOT NULL REFERENCES accounts ON DELETE CASCADE,
        slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 3),
        class text NOT NULL CHECK (
          class IN ('warrior', 'welldigger', 'archer', 'shade', 'mage', 'herbalist')
        ),
        level smallint NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 20),
        xp integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
        points double precision NOT NULL DEFAULT 0 CHECK (points >= 0),
        -- The multiplier on drop chances, in percent: 100 is 1.0.
        luck smallint NOT NULL DEFAULT 100 CHECK (luck BETWEEN 50 AND 100),
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (account_id, slot),
        -- The target of the foreign key that keeps an item and its character on one account.
        UNIQUE (id, account_id)
      );

      -- One row per item with one place, so an item cannot be in two places at once.
      -- Slots: equipped 0-3 (weapon, class item, armour, ring), backpack 0-7, storage 0-23.
      CREATE TABLE items (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        definition text NOT NULL,
        account_id integer NOT NULL REFERENCES accounts ON DELETE CASCADE,
        -- NULL in storage, which all characters of the account share.
        character_id integer,
        place text NOT NULL,
        slot smallint NOT NULL,
        FOREIGN KEY (character_id, account_id)
          REFERENCES characters (id, account_id) ON DELETE CASCADE,
        CONSTRAINT items_place_check CHECK (
          (place = 'equipped' AND character_id IS NOT NULL AND slot BETWEEN 0 AND 3) OR
          (place = 'backpack' AND character_id IS NOT NULL AND slot BETWEEN 0 AND 7) OR
          (place = 'storage' AND character_id IS NULL AND slot BETWEEN 0 AND 23)
        ),
        -- One item per slot. Deferrable, so that one UPDATE can swap two items.
        CONSTRAINT items_one_per_slot
          UNIQUE NULLS NOT DISTINCT (account_id, character_id, place, slot) DEFERRABLE
      );

      -- History for finding duplicated items. No foreign keys: it outlives what it describes.
      CREATE TABLE item_log (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        item_id uuid NOT NULL,
        definition text NOT NULL,
        action text NOT NULL CHECK (action IN ('create', 'move', 'delete')),
        -- Where the item is afterwards, or was before it was deleted.
        account_id integer NOT NULL,
        character_id integer,
        place text NOT NULL,
        slot smallint NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX item_log_item_id_idx ON item_log (item_id);

      -- Written by the database, so that no code path can forget it.
      CREATE FUNCTION log_item() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE
        item items := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
      BEGIN
        IF TG_OP = 'UPDATE' AND NEW IS NOT DISTINCT FROM OLD THEN
          RETURN NULL;
        END IF;
        INSERT INTO item_log
          (item_id, definition, action, account_id, character_id, place, slot)
        VALUES (
          item.id,
          item.definition,
          CASE TG_OP WHEN 'INSERT' THEN 'create' WHEN 'UPDATE' THEN 'move' ELSE 'delete' END,
          item.account_id,
          item.character_id,
          item.place,
          item.slot
        );
        RETURN NULL;
      END
      $$;
      CREATE TRIGGER items_log AFTER INSERT OR UPDATE OR DELETE ON items
        FOR EACH ROW EXECUTE FUNCTION log_item();
    `,
  },
  {
    name: '002-character-names',
    // The version before this one never creates characters, so it works with the new column too.
    sql: `ALTER TABLE characters ADD COLUMN name text NOT NULL DEFAULT ''`,
  },
  {
    name: '003-level-50',
    sql: `
      ALTER TABLE characters DROP CONSTRAINT characters_level_check;
      ALTER TABLE characters ADD CONSTRAINT characters_level_check CHECK (level BETWEEN 1 AND 50);
      `,
  },
  {
    name: '004-potions',
    // Every character starts with two of each, also those created before.
    sql: `
      ALTER TABLE characters
        ADD COLUMN health_potions smallint NOT NULL DEFAULT 2 CHECK (health_potions >= 0),
        ADD COLUMN mana_potions smallint NOT NULL DEFAULT 2 CHECK (mana_potions >= 0)
    `,
  },
  {
    name: '005-account-security',
    sql: `
      ALTER TABLE accounts
        ADD COLUMN role text NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
        -- When its owner followed a link sent to the current address.
        ADD COLUMN email_confirmed_at timestamptz;

      -- The links sent by email. Like for sessions, only a hash of the token is stored.
      CREATE TABLE account_tokens (
        token_hash bytea PRIMARY KEY,
        account_id integer NOT NULL REFERENCES accounts ON DELETE CASCADE,
        purpose text NOT NULL CHECK (purpose IN ('confirm', 'reset')),
        -- The link proves that its reader owns this address, and no other.
        email text NOT NULL,
        expires_at timestamptz NOT NULL
      );
      CREATE INDEX account_tokens_account_id_idx ON account_tokens (account_id);
    `,
  },
  {
    name: '006-plan',
    sql: `
      CREATE TABLE proposals (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        account_id integer NOT NULL REFERENCES accounts ON DELETE CASCADE,
        status text NOT NULL DEFAULT 'proposed'
          CHECK (status IN ('proposed', 'queued', 'started', 'done')),
        title text NOT NULL,
        description text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX proposals_account_id_idx ON proposals (account_id);

      CREATE TABLE plan_reactions (
        account_id integer NOT NULL REFERENCES accounts ON DELETE CASCADE,
        -- A task of planTasks.ts, or "p" and the number of a proposal. So not a foreign key.
        card text NOT NULL,
        reaction text NOT NULL CHECK (reaction IN ('like', 'dislike', 'love')),
        PRIMARY KEY (account_id, card)
      );
    `,
  },
  {
    name: '007-elixirs',
    sql: `
      -- How many elixirs of each stat a character has drunk.
      CREATE TABLE elixirs (
        character_id integer NOT NULL REFERENCES characters ON DELETE CASCADE,
        stat text NOT NULL
          CHECK (stat IN ('hp', 'mana', 'attack', 'defence', 'speed', 'dexterity')),
        count smallint NOT NULL CHECK (count > 0),
        PRIMARY KEY (character_id, stat)
      )
    `,
  },
  {
    name: '008-character-history',
    // Nobody counted before, so characters created earlier start from nothing too.
    sql: `
      ALTER TABLE characters
        ADD COLUMN deaths integer NOT NULL DEFAULT 0 CHECK (deaths >= 0),
        -- The numbers of the monsters in \`Kind\`, each once.
        ADD COLUMN bosses integer[] NOT NULL DEFAULT '{}',
        -- A name to show, such as a zone of the Outlands.
        ADD COLUMN last_place text
    `,
  },
  {
    name: '009-backpack-pages',
    // Two more pages of 8 slots. The version before this one shows what lies there as if it were in
    // the chest, but only until it is replaced again, and loses nothing.
    sql: `
      ALTER TABLE items DROP CONSTRAINT items_place_check;
      ALTER TABLE items ADD CONSTRAINT items_place_check CHECK (
        (place = 'equipped' AND character_id IS NOT NULL AND slot BETWEEN 0 AND 3) OR
        (place = 'backpack' AND character_id IS NOT NULL AND slot BETWEEN 0 AND 23) OR
        (place = 'storage' AND character_id IS NULL AND slot BETWEEN 0 AND 23)
      )
    `,
  },
  {
    name: '010-daily-quests',
    // The missions of the last day the character played, see `DailyQuests`.
    sql: `ALTER TABLE characters ADD COLUMN quests jsonb NOT NULL DEFAULT '{"day": "", "list": []}'`,
  },
  {
    name: '011-coins',
    sql: `
      -- What the character has earned minus what it has spent, so it can be below 0. The coins of an
      -- account are the sum over its characters and what deleted ones have left in accounts.coins.
      ALTER TABLE characters ADD COLUMN coins integer NOT NULL DEFAULT 0;
      ALTER TABLE accounts ADD COLUMN coins integer NOT NULL DEFAULT 0;
    `,
  },
  {
    name: '012-chest-pages',
    // Five more pages of 24 slots. The version before this one does not show what lies there, but
    // loses nothing.
    sql: `
      ALTER TABLE items DROP CONSTRAINT items_place_check;
      ALTER TABLE items ADD CONSTRAINT items_place_check CHECK (
        (place = 'equipped' AND character_id IS NOT NULL AND slot BETWEEN 0 AND 3) OR
        (place = 'backpack' AND character_id IS NOT NULL AND slot BETWEEN 0 AND 23) OR
        (place = 'storage' AND character_id IS NULL AND slot BETWEEN 0 AND 143)
      )
    `,
  },
  {
    name: '013-nemesis',
    // The monster that waits for the revenge of the character, see `Nemesis`.
    sql: `ALTER TABLE characters ADD COLUMN nemesis jsonb`,
  },
  {
    name: '020-shop',
    // Three more pages of the chest too. Like before, an older version only does not show them.
    sql: `
      -- What the character has bought for its account. Like coins, those of an account are the ones
      -- of all its characters and what deleted ones have left in accounts.unlocks.
      ALTER TABLE characters
        ADD COLUMN unlocks text[] NOT NULL DEFAULT '{}',
        ADD COLUMN dye text;
      ALTER TABLE accounts ADD COLUMN unlocks text[] NOT NULL DEFAULT '{}';
      ALTER TABLE items DROP CONSTRAINT items_place_check;
      ALTER TABLE items ADD CONSTRAINT items_place_check CHECK (
        (place = 'equipped' AND character_id IS NOT NULL AND slot BETWEEN 0 AND 3) OR
        (place = 'backpack' AND character_id IS NOT NULL AND slot BETWEEN 0 AND 23) OR
        (place = 'storage' AND character_id IS NULL AND slot BETWEEN 0 AND 215)
      )
    `,
  },
  {
    name: '021-newcomers',
    sql: `
      -- Whether the account has never had a character. Deleting one does not bring it back.
      ALTER TABLE accounts ADD COLUMN newcomer boolean NOT NULL DEFAULT true;
      UPDATE accounts SET newcomer = false WHERE id IN (SELECT account_id FROM characters);
      -- The first character of an account, which gets help with the start.
      ALTER TABLE characters ADD COLUMN newcomer boolean NOT NULL DEFAULT false;
    `,
  },
  {
    name: '022-held-reward',
    // What a character has won but not picked up yet: a list of `{id, item}`, see `HeldItem`.
    sql: `ALTER TABLE characters ADD COLUMN reward jsonb NOT NULL DEFAULT '[]'`,
  },
];
