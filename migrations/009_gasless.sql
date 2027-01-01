-- How much gas Grantis has paid for others each day. Every row is one wallet, one order or "all",
-- so nobody can drain the gas money. Holds no balances: this server never holds a buyer's USDC.

CREATE TABLE IF NOT EXISTS gas_use (
  day    DATE   NOT NULL,
  who    TEXT   NOT NULL,
  kind   TEXT   NOT NULL,
  uses   INTEGER NOT NULL,
  spent  BIGINT NOT NULL,
  PRIMARY KEY (day, who, kind)
);
