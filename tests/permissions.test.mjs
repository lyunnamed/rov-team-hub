import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { compileFunction } from "node:vm";
import ts from "typescript";

// Exercise the real route handlers without production credentials or network access.
const compiled = new Map();
function load(file, dependencies) {
  if (!compiled.has(file)) {
    const source = readFileSync(new URL("../src/" + file + ".ts", import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    compiled.set(file, compileFunction(outputText, ["exports", "require"], { filename: file }));
  }
  const exports = {};
  compiled.get(file)(exports, (name) => dependencies[name] ?? {});
  return exports;
}

const roles = load("lib/roles", {});
async function request(role, method, path, body = {}, fields = {}) {
  const row = { id: 1, requested_by: 1, created_by: 1, assignee_id: 1, proposer_id: 2,
    status: "pending", approve_token: "link", ...fields };
  const writes = [];
  const route = load("app/api/" + path + "/route", {
    "next/server": { NextResponse: Response, after() {} },
    "@/lib/roles": roles,
    "@/lib/auth": { getSessionUser: async () => role && { role, id: 1, username: role } },
    "@/lib/audit": { logAudit: async () => {} },
    "@/lib/db": { getPartByToken: async () => row, getTaskWithItems: async () => row },
    "@/lib/pg": { sql: async (strings) => {
      const statement = strings.join("?").trim();
      if (!statement.startsWith("SELECT")) writes.push(statement);
      return Object.assign([row], { count: 1 });
    } },
  });
  const result = await route[method](
    { json: async () => body, nextUrl: { origin: "https://example.test" } },
    { params: Promise.resolve({ id: "2", token: "link" }) }
  );
  if (result.status >= 400) assert.deepEqual(writes, []);
  return result;
}

for (const role of ["member", "leader", "teacher"]) {
  test(role + " purchase decisions, prices and links", async () => {
    const expected = role === "teacher" ? 200 : 403;
    for (const patch of [{status:"approved"}, {status:"rejected"}, {status:"ordered"},
      {status:"arrived"}, {qty:2, actual_price:10}, {order_vendor:"Vendor"}, {decided_note:"OK"}]) {
      assert.equal((await request(role, "PATCH", "parts/[id]", patch)).status, expected);
    }
    for (const method of ["GET", "POST"]) {
      assert.equal((await request(role, method, "approve/[token]", {decision:"approved"})).status, expected);
    }
    const list = await (await request(role, "GET", "parts")).json();
    assert.equal(list.parts[0].approve_token, role === "member" ? null : "link");
    assert.equal((await request(role, "PATCH", "parts/[id]", {qty:2})).status, 200);
    assert.equal((await request(role, "PATCH", "parts/[id]", {qty:2}, {status:"approved"})).status, expected);
    assert.equal((await request(role, "PATCH", "parts/[id]", {qty:2}, {requested_by:2})).status, role === "member" ? 403 : 200);
  });

  test(role + " task creation, checklist changes and project approval", async () => {
    assert.equal((await request(role, "POST", "tasks", {title:"Frame", cycle_id:1}, {status:"active"})).status, 200);
    const expected = role === "member" ? 403 : 200;
    assert.equal((await request(role, "DELETE", "tasks/[id]")).status, expected);
    assert.equal((await request(role, "POST", "tasks/[id]/items", {text:"Check"})).status, expected);
    assert.equal((await request(role, "PATCH", "items/[id]", {done:true})).status, expected);
    assert.equal((await request(role, "DELETE", "items/[id]")).status, expected);
    for (const status of ["pending_leader", "pending_teacher"]) {
      const response = await request(role, "PATCH", "cycles/[id]", {action:"approve"}, {status});
      assert.equal(response.status, expected);
      if (expected === 200) assert.equal((await response.json()).status, "approved");
    }
  });
}

test("members cannot manage even their own assigned task, other projects or administration", async () => {
  for (const [method, path] of [
    ["PATCH","tasks/[id]"], ["DELETE","cycles/[id]"], ["DELETE","equipment/[id]"],
    ["DELETE","divelogs/[id]"], ["POST","events"], ["PATCH","events/[id]"],
    ["DELETE","events/[id]"], ["PUT","subteams"], ["PATCH","admin/members/[id]"],
    ["POST","admin/members"], ["PUT","admin/settings"],
  ]) assert.equal((await request("member", method, path, {status:"done"})).status, 403, path);
});

test("a link alone grants no access and expired links cannot approve", async () => {
  for (const method of ["GET","POST"]) assert.equal((await request(null, method, "approve/[token]")).status, 401);
  assert.equal((await request("teacher", "POST", "approve/[token]", {decision:"approved"},
    {approve_expires_at:"2001-01-01"})).status, 400);
});

test("leaders cannot create teacher access or reset a teacher password", async () => {
  assert.equal((await request("leader", "PATCH", "admin/members/[id]", {role:"teacher"})).status, 403);
  assert.equal((await request("leader", "PATCH", "admin/members/[id]", {password:"newpass"}, {role:"teacher"})).status, 403);
  assert.equal((await request("leader", "POST", "admin/members", {
    display_name:"Example", username:"example", password:"newpass", role:"teacher",
  })).status, 403);
  assert.equal((await request("leader", "PUT", "admin/settings", {google_teacher_emails:"x@example.test"})).status, 403);
});
