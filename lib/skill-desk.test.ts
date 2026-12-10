import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

import { createSkill } from "@/lib/skill-store";
import {
  briefFromSpark,
  briefSaveError,
  emptySkillMessage,
  filterSkills,
  groupSkills,
  shelfForSkill,
  skillFilters,
  suggestSkillName,
  type DeskSkill,
} from "@/lib/skill-desk";
import { discoverSkills } from "@/lib/skills";
import { makeHome } from "@/lib/test-home";

beforeEach(() => {
  makeHome();
});

const install: DeskSkill = {
  name: "packing-list",
  description: "Build a packing list from the destination and the forecast.",
  path: ".agents/skills/packing-list",
  origin: "project",
};

const home: DeskSkill = {
  name: "fare-notes",
  description: "Look up a fare the user already has a link for.",
  path: "~/.agents/skills/fare-notes",
  origin: "global",
};

const older: DeskSkill = {
  name: "old-note",
  description: "A leftover skill from the old folder.",
  path: "skills/old-note",
  origin: "legacy",
};

describe("skill desk shelves", () => {
  const skills = [install, home, older];

  it("groups skills by the folder they were read from", () => {
    expect(shelfForSkill(install)).toMatchObject({ id: "install", hint: ".agents/skills" });
    expect(shelfForSkill(home)).toMatchObject({ id: "home", hint: "~/.agents/skills" });
    expect(shelfForSkill(older)).toMatchObject({ id: "older", hint: "skills/" });
    expect(shelfForSkill({ ...install, path: "repo/.agents/packing-list" }).id).toBe("project");
    expect(groupSkills(skills).map((group) => group.shelf.id)).toEqual(["install", "older", "home"]);
  });

  it("searches name, description, and path, and respects the shelf", () => {
    expect(filterSkills(skills, "fare", "all").map((skill) => skill.name)).toEqual(["fare-notes"]);
    expect(filterSkills(skills, "FORECAST", "all").map((skill) => skill.name)).toEqual(["packing-list"]);
    expect(filterSkills(skills, "leftover", "home")).toEqual([]);
    expect(filterSkills(skills, "skills/old", "all").map((skill) => skill.name)).toEqual(["old-note"]);
    expect(filterSkills(skills, "", "install").map((skill) => skill.name)).toEqual(["packing-list"]);
    expect(filterSkills(skills, "   ", "all")).toHaveLength(3);
  });

  it("offers home and install filters, and older only when that folder has a skill", () => {
    expect(skillFilters([install, home]).map((filter) => filter.id)).toEqual(["all", "install", "home"]);
    expect(skillFilters(skills).map((filter) => filter.id)).toEqual(["all", "install", "home", "older"]);
    expect(emptySkillMessage("trains", "all")).toMatch(/search/);
    expect(emptySkillMessage("", "home")).toMatch(/~\/\.agents\/skills/);
    expect(emptySkillMessage("", "all")).toMatch(/No skills/);
  });

  it("places a skill discovered on disk on the shelf its folder implies", () => {
    const root = process.env.MERIDIAN_HOME ?? "";
    const global = path.join(root, "global-skills");
    writeSkill(path.join(global, "fare-notes"), "fare-notes", "Look up a fare the user already has a link for.", "Check the link.");
    writeSkill(path.join(root, "skills", "old-note"), "old-note", "A leftover skill from the old folder.", "Use the new folder.");
    process.env.MERIDIAN_GLOBAL_SKILLS = global;

    const found = discoverSkills().skills;
    const shelf = (name: string) => {
      const skill = found.find((item) => item.name === name);
      expect(skill).toBeTruthy();
      return shelfForSkill({ origin: skill!.origin, path: skill!.rel }).id;
    };
    expect(shelf("packing-list")).toBe("install");
    expect(shelf("fare-notes")).toBe("home");
    expect(shelf("old-note")).toBe("older");
  });
});

describe("skill brief", () => {
  it("shapes a spark into a brief the skill store can save", () => {
    const brief = briefFromSpark("Write a packing list from the weekend forecast.");
    expect(brief.name).toBe("write-packing-list-weekend-forecast");
    expect(brief.description).toContain("weekend forecast");
    expect(brief.body).toContain("## Spark");
    expect(brief.body).toContain("weekend forecast");
    expect(brief.truncated).toBe(false);
    createSkill({
      name: brief.name,
      description: brief.description,
      body: brief.body,
      disableModelInvocation: false,
      references: [],
    });
    const saved = discoverSkills().skills.find((skill) => skill.name === brief.name);
    expect(saved?.origin).toBe("project");
    expect(saved?.rel).toBe(`.agents/skills/${brief.name}`);
    expect(saved?.body).toContain("weekend forecast");
  });

  it("skips a reserved mode name and a name already on disk", () => {
    expect(suggestSkillName("ask")).toBe("");
    expect(suggestSkillName("Plan the day")).toBe("plan-day");
    expect(suggestSkillName("Write a note", ["write-note"])).toBe("write-note-2");
    expect(briefFromSpark("   ")).toEqual({ name: "", description: "", body: "", truncated: false });
    const brief = briefFromSpark("Write a note", ["write-note"]);
    expect(brief.name).toBe("write-note-2");
    expect(briefSaveError({ ...brief, taken: ["write-note"] })).toBeNull();
    expect(briefSaveError({ name: "ask", description: "Nope.", body: "Nope.", taken: [] })).toMatch(/reserved/);
    expect(briefSaveError({ name: "", description: "", body: "", taken: [] })).toMatch(/required/);
  });

  it("cuts a long spark at the skill limits instead of writing past them", () => {
    const brief = briefFromSpark(`${"word ".repeat(8000)}end`);
    expect(brief.description.length).toBeLessThanOrEqual(1024);
    expect(brief.body.length).toBeLessThanOrEqual(20_000);
    expect(brief.truncated).toBe(true);
    expect(() =>
      createSkill({
        name: "long-spark",
        description: brief.description,
        body: brief.body,
        disableModelInvocation: false,
        references: [],
      }),
    ).not.toThrow();
  });
});

function writeSkill(dir: string, name: string, description: string, body: string) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "SKILL.md"), `---\nname: ${name}\ndescription: "${description}"\n---\n${body}\n`);
}
