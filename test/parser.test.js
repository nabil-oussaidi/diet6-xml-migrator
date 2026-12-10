import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DOMParser } from "@xmldom/xmldom";
import { parseDiet6Archive } from "../src/parser.js";

test("extrait correctement un patient et sa consultation depuis D6_Datas.dt6", () => {
    const contentDatas = fs.readFileSync(
        new URL("../fixtures/D6_Datas.dt6", import.meta.url),
        "utf8"
    );
    const parser = new DOMParser();

    const res = parseDiet6Archive({
        contentDatas,
        today: new Date(2026, 11, 10),
        parseXml: (xml) => parser.parseFromString(xml, "text/xml"),
    });

    assert.equal(res.patients.length, 1);
    assert.equal(res.patients[0].nomPrenom, "Dupont Camille");
    assert.equal(res.patients[0].dateNaissance, "1992-05-14");
    assert.equal(res.consultationsPassees.length, 1);
    assert.equal(res.consultationsPassees[0].imc, 24.3);
assert.equal(res.consultationsPassees[0].masseGrasseKg, 28);
});
