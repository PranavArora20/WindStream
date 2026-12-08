import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import mongoose from "mongoose";
import Review from "../models/review.js";
import User from "../models/user.js";
import routes from "../routes/index.js";

const uri = process.env.TEST_MONGODB_URI;

if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(uri ?? "")) {
  throw new Error(
    "Set TEST_MONGODB_URI to a local MongoDB server, e.g. mongodb://127.0.0.1:27017"
  );
}

process.env.JWT_SECRET = randomBytes(32).toString("hex");

const ORIGIN = "https://windstreamm.netlify.app";
const SEEN = "The text the admin has read.";
const UNSEEN = "A replacement nobody has moderated.";

let server;
let base;
let admin;
let secondAdmin;

const request = async (method, path, cookie, body) => {
  const res = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie && { cookie }) },
    body: body && JSON.stringify(body),
  });
  return { code: res.status, body: await res.json(), headers: res.headers };
};

const signIn = async (isAdmin = false) => {
  const email = `${randomBytes(6).toString("hex")}@example.test`;
  const password = randomBytes(18).toString("base64");
  await User.create({ name: "Concurrency test", title: "Tester", role: "Tester", email, password, isAdmin });
  const { headers } = await request("POST", "/user/login", null, { email, password });
  return headers.get("set-cookie").split(";")[0];
};

const CONFLICT =
  "This review changed while you were editing. Your draft has been preserved. Review the latest status and submit again.";

const submit = (author, comment, version, rating = 4) =>
  request("PUT", "/review/me", author, { rating, comment, version });

const load = async (author) => (await request("GET", "/review/me", author)).body.review;

const moderate = (by, review, status) =>
  request("PUT", `/review/${review._id}/status`, by, { status, version: review.__v });

const publicComments = async () =>
  (await request("GET", "/review/public?limit=100")).body.reviews.map((r) => r.comment);

// Pauses the next database write that sets `field`, so another request can finish first.
const holdNextWrite = (field) => {
  const methods = ["updateOne", "findOneAndUpdate"];
  let reached;
  let release;
  const arrived = new Promise((resolve) => (reached = resolve));
  const opened = new Promise((resolve) => (release = resolve));

  methods.forEach((method) => {
    const original = Review.collection[method];
    Review.collection[method] = async function (...args) {
      if (args[1]?.$set?.[field] !== undefined) {
        methods.forEach((name) => delete Review.collection[name]);
        reached();
        await opened;
      }
      return original.apply(this, args);
    };
  });

  return { arrived, release };
};

describe("review moderation under concurrency", { timeout: 60000 }, () => {
  before(async () => {
    await mongoose.connect(uri, { dbName: `ws_concurrency_${randomBytes(6).toString("hex")}` });
    await Promise.all([User.init(), Review.init()]);

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api", routes);
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}/api`;

    admin = await signIn(true);
    secondAdmin = await signIn(true);
  });

  beforeEach(() => Review.deleteMany({}));

  after(async () => {
    server?.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it("rejects an edit when an approval lands while it is being saved", async () => {
    const author = await signIn();
    await submit(author, SEEN);
    const seen = await load(author);

    const edit = holdNextWrite("comment");
    const editing = submit(author, UNSEEN, seen.__v);
    await edit.arrived;
    assert.equal((await moderate(admin, seen, "approved")).code, 200);
    edit.release();

    assert.equal((await editing).code, 409);
    assert.deepEqual(await publicComments(), [SEEN]);

    assert.equal((await submit(author, UNSEEN, (await load(author)).__v)).code, 200);
    assert.equal((await load(author)).status, "pending");
    assert.deepEqual(await publicComments(), []);
  });

  it("rejects an approval when an edit lands while it is being saved", async () => {
    const author = await signIn();
    await submit(author, SEEN);
    const seen = await load(author);

    const approval = holdNextWrite("moderatedBy");
    const approving = moderate(admin, seen, "approved");
    await approval.arrived;
    assert.equal((await submit(author, UNSEEN, seen.__v)).code, 200);
    approval.release();

    assert.equal((await approving).code, 409);
    const stored = await load(author);
    assert.equal(stored.status, "pending");
    assert.equal(stored.comment, UNSEEN);
    assert.deepEqual(await publicComments(), []);
  });

  it("rejects an approval of a version that was edited after the admin loaded it", async () => {
    const author = await signIn();
    await submit(author, SEEN);
    const seen = await load(author);
    await submit(author, UNSEEN, seen.__v);

    assert.equal((await moderate(admin, seen, "approved")).code, 409);
    assert.deepEqual(await publicComments(), []);
  });

  it("hides an approved review again as soon as it is edited", async () => {
    const author = await signIn();
    await submit(author, SEEN);
    await moderate(admin, await load(author), "approved");

    assert.equal((await submit(author, UNSEEN, (await load(author)).__v)).code, 200);
    const stored = await load(author);
    assert.equal(stored.status, "pending");
    assert.equal(stored.moderatedAt, undefined);
    assert.deepEqual(await publicComments(), []);
  });

  it("lets only one of two overlapping edits win", async () => {
    const author = await signIn();
    await submit(author, SEEN);
    const { __v } = await load(author);

    const first = holdNextWrite("comment");
    const firstEditing = submit(author, "The first of two overlapping edits.", __v);
    await first.arrived;
    assert.equal((await submit(author, UNSEEN, __v)).code, 200);
    first.release();

    assert.equal((await firstEditing).code, 409);
    assert.equal((await load(author)).comment, UNSEEN);
  });

  it("lets only one of two overlapping admin decisions win", async () => {
    const author = await signIn();
    await submit(author, SEEN);
    const seen = await load(author);

    const approval = holdNextWrite("moderatedBy");
    const approving = moderate(admin, seen, "approved");
    await approval.arrived;
    assert.equal((await moderate(secondAdmin, seen, "rejected")).code, 200);
    approval.release();

    assert.equal((await approving).code, 409);
    assert.equal((await load(author)).status, "rejected");
  });

  it("rejects a save from a tab holding an older version, then accepts it once refreshed", async () => {
    const author = await signIn();
    await submit(author, SEEN);
    const { __v: loadedByBothTabs } = await load(author);
    assert.equal((await submit(author, UNSEEN, loadedByBothTabs, 5)).code, 200);

    const stale = await submit(author, "The draft left in the first tab.", loadedByBothTabs, 2);
    assert.equal(stale.code, 409);
    assert.equal(stale.body.message, CONFLICT);
    const latest = await load(author);
    assert.equal(latest.comment, UNSEEN);
    assert.equal(latest.rating, 5);

    const retried = await submit(author, "The draft left in the first tab.", latest.__v, 2);
    assert.equal(retried.code, 200);
    const stored = await load(author);
    assert.equal(stored.comment, "The draft left in the first tab.");
    assert.equal(stored.rating, 2);
    assert.equal(stored.status, "pending");
  });

  it("rejects a save based on the version before a moderation decision", async () => {
    const author = await signIn();
    await submit(author, SEEN);
    const seen = await load(author);
    await moderate(admin, seen, "approved");

    assert.equal((await submit(author, UNSEEN, seen.__v)).code, 409);
    assert.deepEqual(await publicComments(), [SEEN]);
    assert.equal((await submit(author, UNSEEN, (await load(author)).__v)).code, 200);
    assert.deepEqual(await publicComments(), []);
  });

  it("does not let a missing or malformed version replace an existing review", async () => {
    const author = await signIn();
    await submit(author, SEEN);

    for (const version of [undefined, null, "0", { $ne: -1 }, [0]]) {
      const res = await submit(author, UNSEEN, version);
      assert.equal(res.code, 409, `version ${JSON.stringify(version)}`);
      assert.equal(res.body.message, CONFLICT);
    }
    assert.equal((await load(author)).comment, SEEN);
  });

  it("never publishes unseen text when edits and approvals run unsynchronised", async (t) => {
    const author = await signIn();
    const outcomes = {};

    for (let i = 0; i < 100; i++) {
      const original = `Original text of round ${i}.`;
      await Review.deleteMany({});
      await submit(author, original);
      const seen = await load(author);

      const delay = (max) => new Promise((resolve) => setTimeout(resolve, Math.random() * max));
      const [edit, approval] = await Promise.all([
        delay(6).then(() => submit(author, `${UNSEEN} ${i}`, seen.__v)),
        delay(24).then(() => moderate(admin, seen, "approved")),
      ]);

      assert.ok([200, 409].includes(edit.code), `edit returned ${edit.code}`);
      assert.ok([200, 409].includes(approval.code), `approval returned ${approval.code}`);
      assert.ok(edit.code === 200 || approval.code === 200, "both requests were rejected");
      for (const comment of await publicComments()) {
        assert.equal(comment, original, `round ${i} published unseen text`);
      }

      const outcome = `edit ${edit.code} / approval ${approval.code}`;
      outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
    }

    t.diagnostic(JSON.stringify(outcomes));
  });
});
