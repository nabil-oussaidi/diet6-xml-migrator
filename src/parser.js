export function extraire(tag, parent) {
    if (!parent) return "";
    const noeud = parent.getElementsByTagName(tag)[0];
    return noeud ? noeud.textContent.trim() : "";
}

export function extraireListeString(tag, parent) {
    if (!parent) return "";
    const node = parent.getElementsByTagName(tag)[0];
    if (!node) return "";
    return Array.from(node.getElementsByTagName("string"))
        .map((s) => s.textContent.trim())
        .filter(Boolean)
        .join("\n");
}

export function lireNb(tag, parent) {
    const v = extraire(tag, parent);
    if (!v) return null;
    const parsed = parseFloat(v.replace(",", "."));
    return Number.isNaN(parsed) ? null : parsed;
}

export function formaterDateNaissance(raw) {
    if (!raw) return "";
    if (raw.includes("/")) {
        const p = raw.split("/");
        if (p.length === 3) {
            return `${p[2]}-${p[1].padStart(2, "0")}-${p[0].padStart(2, "0")}`;
        }
    }
    return raw.split("T")[0];
}

export function normaliserDateConsultation(raw) {
    if (!raw) return null;
    let d = raw;
    if (d.includes("T")) d = d.split("T")[0];
    if (d.includes("-")) {
        const parts = d.split("-");
        if (parts.length === 3) {
            d = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
    }
    return d;
}

export function calculerMassesEnKg(
    poids,
    { brutEau, brutGrasse, brutMaigre, masseOsseuse }
) {
    let estEnPourcentage = true;

    if (poids !== null) {
        if (
            (brutGrasse !== null && brutGrasse >= poids) ||
            (brutMaigre !== null && brutMaigre >= poids)
        ) {
            estEnPourcentage = true;
        } else if (brutGrasse !== null && brutMaigre !== null) {
            const somme = brutGrasse + brutMaigre;
            estEnPourcentage = Math.abs(somme - 100) <= Math.abs(somme - poids);
        } else if (brutGrasse !== null && brutMaigre === null) {
            estEnPourcentage = brutGrasse > poids * 0.6;
        }
    }

    const convertirEnKg = (valBrute) => {
        if (valBrute === null || poids === null) return null;
        return estEnPourcentage
            ? Number(((valBrute * poids) / 100).toFixed(2))
            : Number(valBrute.toFixed(2));
    };

    return {
        masseEauKg: convertirEnKg(brutEau),
        masseGrasseKg: convertirEnKg(brutGrasse),
        masseMaigreKg: convertirEnKg(brutMaigre),
        masseOsseuseKg: masseOsseuse,
        masseMusculaireKg: null,
    };
}

export function parseDiet6Archive({
    contentDatas,
    contentPlanning = "",
    fichiersCompta = [],
    contentTablePatient = "",
    today = new Date(),
    parseXml = (xmlStr) => new DOMParser().parseFromString(xmlStr, "text/xml"),
}) {
    if (!contentDatas) {
        throw new Error("Le fichier D6_Datas.dt6 est introuvable.");
    }

    const xmlDatas = parseXml(contentDatas);
    const clients = Array.from(xmlDatas.getElementsByTagName("CL_Client"));

    const aujourdhuiStr =
        today.getFullYear() +
        String(today.getMonth() + 1).padStart(2, "0") +
        String(today.getDate()).padStart(2, "0");

    const dateJourDebut = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate()
    );

    const patients = [];
    const consultationsPassees = [];
    const consultationsFutures = [];
    const documentsReferences = [];
    const rapportErreurs = [];
    const diet6IndexById = {};

    for (let i = 0; i < clients.length; i++) {
        const client = clients[i];
        const estSupprime = extraire("supprimé", client) === "true";
        const estCache = extraire("Caché", client) === "true";

        let statutInitial = "actif";
        if (estSupprime) statutInitial = "archive";
        else if (estCache) statutInitial = "inactif";

        const diet6Id = extraire("MyID", client);
        const nomPrenom =
            `${extraire("Nom", client)} ${extraire("Prénom", client)}`.trim() ||
            "Patient Anonyme";
        const civilite = extraire("Civilité", client) || "Mme";
        const adresse =
            `${extraire("Adr1", client)} ${extraire("Adr2", client)}`.trim();
        const cp = extraire("CP", client);
        const ville = extraire("Ville", client);
        const telephone = [extraire("Tel1", client), extraire("Tel2", client)]
            .filter(Boolean)
            .join(" / ");
        const email = extraire("Mail", client);
        const profession = extraire("Profession", client);
        const situationFamille = extraire("SituationFamille", client);
        const motif = extraire("Motif", client);
        const dateNaiss = formaterDateNaissance(
            extraire("dateNaissance", client)
        );

        const tabac = extraire("Tabac", client) || "false";
        const alcool = extraire("Alcool", client) || "false";
        const pacemaker = extraire("PaceMaker", client) || "false";
        const corticoides = extraire("Corticoides", client) || "false";
        const menopause = extraire("IsMénopause", client) || "false";

        const extraireSectionMedicale = (nomBalise, titre) => {
            const section = client.getElementsByTagName(nomBalise)[0];
            if (!section) return "";
            const datas = Array.from(section.getElementsByTagName("CL_datas"));
            const lignes = [];

            for (const d of datas) {
                const n =
                    d.getElementsByTagName("Nom")[0]?.textContent?.trim() || "";
                const data1Node = d.getElementsByTagName("Data1")[0];
                const data2Node = d.getElementsByTagName("Data2")[0];
                const stringsArray = [];

                for (const node of [data1Node, data2Node]) {
                    if (!node) continue;
                    const strNodes = node.getElementsByTagName("string");
                    if (strNodes.length > 0) {
                        stringsArray.push(
                            ...Array.from(strNodes)
                                .map((s) => s.textContent.trim())
                                .filter(Boolean)
                        );
                    } else if (node.textContent.trim()) {
                        stringsArray.push(node.textContent.trim());
                    }
                }

                const contenu = stringsArray.join(" - ");
                if (n && n !== "0" && contenu)
                    lignes.push(`- ${n} : ${contenu}`);
                else if (n && n !== "0") lignes.push(`- ${n}`);
                else if (contenu) lignes.push(`- ${contenu}`);
            }

            return lignes.length > 0
                ? `${titre} :\n${lignes.join("\n")}\n\n`
                : "";
        };

        const antecedentsComplets = (
            extraireSectionMedicale("Patho", "🩺 Pathologies") +
            extraireSectionMedicale("Allergies", "🤧 Allergies") +
            extraireSectionMedicale("Ant_Chi", "⚕️ Chirurgie") +
            extraireSectionMedicale("Ant_Fams", "👨‍👩‍👧‍👦 Antécédents Familiaux") +
            extraireSectionMedicale("Enquete", "🕵️ Habitudes & Enquêtes")
        ).trim();

        let jtTxt = "";
        const jts = client.getElementsByTagName("JT");
        if (jts && jts.length > 0) {
            const lastJt = jts[jts.length - 1];
            const repasTags = [
                { tag: "PetitDéjeuner", titre: "☕ Petit-Déjeuner" },
                { tag: "Déjeuner", titre: "🍽️ Déjeuner" },
                { tag: "Gouter", titre: "🍎 Goûter" },
                { tag: "Diner", titre: "🍲 Dîner" },
                { tag: "Collations", titre: "🍪 Collations" },
                { tag: "Grignotages", titre: "⚠️ Grignotages" },
                { tag: "Hydratation", titre: "💧 Hydratation" },
            ];
            for (const r of repasTags) {
                const repasNode = lastJt.getElementsByTagName(r.tag)[0];
                if (!repasNode) continue;
                const items = Array.from(
                    repasNode.getElementsByTagName("string")
                )
                    .map((s) => s.textContent.trim())
                    .filter(Boolean);
                if (items.length > 0) {
                    jtTxt += `${r.titre} :\n- ${items.join("\n- ")}\n\n`;
                }
            }
        }

        const tableauGrossesses = [];
        const noeudGrossesses = client.getElementsByTagName("Grossesses")[0];
        if (noeudGrossesses) {
            const listeG = Array.from(
                noeudGrossesses.getElementsByTagName("CL_Grossesse")
            );
            for (const g of listeG) {
                const dateBrute = extraire("DateNaiss", g);
                if (
                    dateBrute &&
                    !dateBrute.includes("1900-01-01") &&
                    !dateBrute.includes("0001-01-01")
                ) {
                    const commentaires = [
                        extraire("P1", g),
                        extraire("P2", g),
                        extraire("P3", g),
                        extraire("Pt", g),
                        extraire("Complications", g),
                        extraire("Comm", g),
                    ]
                        .filter(Boolean)
                        .join(" - ");

                    tableauGrossesses.push({
                        date: dateBrute.split("T")[0],
                        desc: commentaires,
                    });
                }
            }
        }

        const metaDiet6 = {
            medecinId: extraire("MédecinID", client),
            mutuelleId: extraire("MutuelleID", client),
            caisseId: extraire("CaisseID", client),
            mutRemb: extraire("Mut_Remb", client),
            bs: extraire("BS", client),
            documents: extraire("Documents", client),
            listeDocs: extraire("ListeDocs", client),
            sms: extraire("SMS", client),
            lat: extraire("Lat", client),
            lng: extraire("Lng", client),
            grossesses: tableauGrossesses,
        };

        const docNode = client.getElementsByTagName("Documents")[0];
        if (docNode) {
            for (const s of Array.from(
                docNode.getElementsByTagName("string")
            )) {
                const cheminAbsolu = s.textContent.trim();
                if (!cheminAbsolu) continue;
                const nomFichier = cheminAbsolu
                    .split("\\")
                    .pop()
                    .split("/")
                    .pop();
                documentsReferences.push({
                    diet6Id,
                    nomPrenom,
                    cheminAbsolu,
                    nomFichier,
                });
            }
        }

        let activite = extraireListeString("Activité", client);
        let pointsAcquis = extraireListeString("PointsAcquis", client);
        let erreurs = extraireListeString("Erreurs", client);
        // Balise orthographiée "Commantaires" dans les exports Diet6 d'origine
        let commentaires = extraireListeString("Commantaires", client);
        let histoirePoids = extraireListeString("PoidsObjectif", client);
        let sommeilAnxiete = extraireListeString("Anxiété", client);
        let troublesAlim = extraireListeString("Troubles", client);
        let habitudes = extraireListeString("Habitudes_autres", client);
        let aversions = extraireListeString("Aversions", client);

        const rdvs = Array.from(client.getElementsByTagName("CL_RDV"));
        const datesConsults = [];
        let prochainRdv = null;

        for (const rdv of rdvs) {
            const d = normaliserDateConsultation(extraire("DateRDV", rdv));
            if (!d) {
                rapportErreurs.push(
                    "Consultation ignorée (Date absente ou illisible)."
                );
                continue;
            }

            const p = d.split("/");
            const dateRdvObj = new Date(
                Number(p[2]),
                Number(p[1]) - 1,
                Number(p[0])
            );

            if (dateRdvObj > dateJourDebut) {
                prochainRdv = d;
                consultationsFutures.push({ diet6Id, dateRdv: d });
                continue;
            }

            datesConsults.push(d);

            const pds = lireNb("Poids", rdv);
            let tlle = lireNb("Taille", rdv);
            if (tlle && tlle < 3) tlle = Math.round(tlle * 100);
            const imc =
                pds && tlle
                    ? Number((pds / Math.pow(tlle / 100, 2)).toFixed(1))
                    : null;

            const notes =
                `${extraire("Texte", rdv)}\n${extraire("Comments", rdv)}`.trim();

            const act = extraireListeString("Activité", rdv);
            if (act) activite = act;
            const pt = extraireListeString("PointsAcquis", rdv);
            if (pt) pointsAcquis = pt;
            const err = extraireListeString("Erreurs", rdv);
            if (err) erreurs = err;
            const comm = extraireListeString("Commantaires", rdv);
            if (comm) commentaires = comm;
            const hp = extraireListeString("PoidsObjectif", rdv);
            if (hp) histoirePoids = hp;
            const anx = extraireListeString("Anxiété", rdv);
            if (anx) sommeilAnxiete = anx;
            const trb = extraireListeString("Troubles", rdv);
            if (trb) troublesAlim = trb;
            const hab = extraireListeString("Habitudes_autres", rdv);
            if (hab) habitudes = hab;
            const avr = extraireListeString("Aversions", rdv);
            if (avr) aversions = avr;

            const montant = lireNb("Montant", rdv);
            const modeReglement = extraire("ModeRèglement", rdv) || "CB";
            const typeConsultation =
                extraire("TypeConsultation", rdv) || "Suivi";

            const cabNum = parseInt(extraire("Cabinet", client), 10);
            const lieu =
                Number.isNaN(cabNum) || cabNum <= 0
                    ? "Principal"
                    : `Cabinet ${cabNum + 1}`;

            const masses = calculerMassesEnKg(pds, {
                brutEau: lireNb("MasseEau", rdv),
                brutGrasse: lireNb("MasseGrasse", rdv),
                brutMaigre: lireNb("MasseMaigre", rdv),
                masseOsseuse: lireNb("MasseOsseuse", rdv),
            });

            const slots = Array.from({ length: 5 }, () => ({
                txt: "",
                status: "nonacquis",
            }));
            const mesObjectifsNode =
                rdv.getElementsByTagName("MesObjectifs")[0];
            if (mesObjectifsNode) {
                const listeObj = Array.from(
                    mesObjectifsNode.getElementsByTagName("CL_Objectif")
                ).reverse();
                listeObj.slice(0, 5).forEach((objNode, index) => {
                    const acquis = extraire("Acquis", objNode) === "true";
                    const encours = extraire("Encours", objNode) === "true";
                    let status = "nonacquis";
                    if (acquis) status = "acquis";
                    else if (encours) status = "encours";
                    const txtNode = objNode.getElementsByTagName("Objectif")[0];
                    const txt = txtNode
                        ? Array.from(txtNode.getElementsByTagName("string"))
                              .map((s) => s.textContent.trim())
                              .filter(Boolean)
                              .join(" ")
                        : "";
                    slots[index] = { txt, status };
                });
            }

            consultationsPassees.push({
                diet6Id,
                dateConsultation: d,
                poids: pds,
                taille: tlle,
                imc,
                notes,
                objectifs: slots,
                ...masses,
                tourTaille: lireNb("TourTaille", rdv),
                tourHanches: lireNb("TourHanche", rdv),
                tourCuisse: lireNb("TourCuisse", rdv),
                tourBras: lireNb("TourBras", rdv),
                montant,
                modeReglement,
                typeConsultation,
                lieu,
                metaDiet6: {
                    factureNom: extraire("FactureNom", rdv),
                    typeReglement: extraire("TypeRèglement", rdv),
                    noCheque: extraire("NoCheque", rdv),
                },
            });
        }

        datesConsults.sort((a, b) => {
            const pA = a.split("/");
            const pB = b.split("/");
            return (
                new Date(Number(pB[2]), Number(pB[1]) - 1, Number(pB[0])) -
                new Date(Number(pA[2]), Number(pA[1]) - 1, Number(pA[0]))
            );
        });

        const patientRecord = {
            diet6Id,
            nomPrenom,
            civilite,
            dateNaissance: dateNaiss,
            adresse,
            codePostal: cp,
            ville,
            telephone,
            email,
            profession,
            situationFamille,
            motif,
            antecedents: antecedentsComplets,
            tabac,
            alcool,
            pacemaker,
            corticoides,
            menopause,
            journeeType: jtTxt.trim(),
            activite,
            pointsAcquis,
            erreurs,
            commentaires,
            histoirePoids,
            sommeilAnxiete,
            troublesAlim,
            habitudes,
            aversions,
            dernierRdv: datesConsults[0] || "Aucun",
            prochainRdv: prochainRdv || "Aucun",
            statut: statutInitial,
            metaDiet6,
        };

        const patientIndex = patients.length;
        patients.push(patientRecord);
        if (diet6Id) {
            diet6IndexById[diet6Id] = patientIndex;
        }
    }

    const agenda = [];
    if (contentPlanning) {
        const xmlPlanning = parseXml(contentPlanning);
        const rdvFuturs = Array.from(
            xmlPlanning.getElementsByTagName("CL_Planning")
        );

        for (const rdv of rdvFuturs) {
            const pIdDiet6 = extraire("PatientID", rdv);
            let dateRdv = extraire("DateRDV", rdv);
            if (!dateRdv) continue;

            if (dateRdv.includes("-") && dateRdv.includes("T")) {
                dateRdv = dateRdv.split("T")[0].split("-").reverse().join("/");
            }
            const parts = dateRdv.split("/");
            if (parts.length !== 3) continue;

            const dateCompare = `${parts[2]}${parts[1]}${parts[0]}`;
            const dureeBrute = extraire("DuréeRDV", rdv);
            let dureeMinutes = 45;
            if (dureeBrute) {
                if (dureeBrute.includes(":")) {
                    const [h, m] = dureeBrute.split(":");
                    dureeMinutes = parseInt(h, 10) * 60 + parseInt(m, 10);
                } else {
                    dureeMinutes = parseInt(dureeBrute, 10);
                }
            }

            agenda.push({
                diet6PatientId: pIdDiet6,
                knownPatient: Object.prototype.hasOwnProperty.call(
                    diet6IndexById,
                    pIdDiet6
                ),
                dateRdv,
                heureRdv: extraire("heureRDV", rdv),
                dureeMinutes,
                commentaire:
                    extraire("PatientRDV", rdv) || "Rendez-vous importé",
                couleur: extraire("Couleur", rdv) || "0",
                isFuture: dateCompare >= aujourdhuiStr,
            });
        }
    }

    const depenses = [];
    for (const text of fichiersCompta) {
        if (!text || text.length < 10) continue;
        const xmlCharges = parseXml(text);

        const extraireFrais = (nomBlocParent, categorieLabel) => {
            const parent = xmlCharges.getElementsByTagName(nomBlocParent)[0];
            if (!parent) return;
            for (const f of Array.from(
                parent.getElementsByTagName("CL_Frais")
            )) {
                const dateDepense = extraire("MyDate", f);
                const libelle =
                    extraire("Libellé", f) ||
                    (nomBlocParent === "MesHorsCA"
                        ? "Recette Hors CA"
                        : "Frais Divers");
                const montantStr = extraire("Montant", f);
                if (!montantStr || !dateDepense) continue;
                const montant = parseFloat(montantStr.replace(",", "."));
                if (Number.isNaN(montant)) continue;

                const cabNum = parseInt(extraire("Cabinet", f), 10);
                const lieu =
                    Number.isNaN(cabNum) || cabNum <= 0
                        ? "Principal"
                        : `Cabinet ${cabNum + 1}`;

                depenses.push({
                    dateDepense,
                    libelle,
                    montant,
                    categorie: categorieLabel,
                    lieu,
                });
            }
        };

        extraireFrais("MesFrais", "Autre");
        extraireFrais("MesHorsCA", "Hors CA");

        const blocCharges = xmlCharges.getElementsByTagName("MesCharges")[0];
        if (blocCharges) {
            for (const c of Array.from(
                blocCharges.getElementsByTagName("CL_Charges")
            )) {
                const annee = extraire("Année", c);
                const mois = extraire("Mois", c);
                const montantStr = extraire("Montant", c);
                const col = extraire("Colonne", c);
                if (!annee || !mois || !montantStr) continue;
                const montant = parseFloat(montantStr.replace(",", "."));
                if (Number.isNaN(montant)) continue;

                const cabNum = parseInt(extraire("Cabinet", c), 10);
                const lieu =
                    Number.isNaN(cabNum) || cabNum <= 0
                        ? "Principal"
                        : `Cabinet ${cabNum + 1}`;

                depenses.push({
                    dateDepense: `01/${mois.padStart(2, "0")}/${annee}`,
                    libelle: `Charge Fixe (Cat. ${col})`,
                    montant,
                    categorie: "Loyer / Local",
                    lieu,
                });
            }
        }
    }

    const rations = [];
    if (contentTablePatient) {
        const xmlTablePat = parseXml(contentTablePatient);
        const rationsXML = Array.from(
            xmlTablePat.getElementsByTagName("CL_TablePatient")
        );

        for (const rationNode of rationsXML) {
            const diet6Id = extraire("ID", rationNode);
            const aliments = [];

            for (const strNode of Array.from(
                rationNode.getElementsByTagName("string")
            )) {
                const ligne = strNode.textContent.trim();
                const parties = ligne.split("\\");
                if (parties.length >= 4) {
                    aliments.push({
                        nom: parties[2],
                        quantite: parseFloat(parties[3]) || 100,
                        kcal: 0,
                        proteines: 0,
                        glucides: 0,
                        lipides: 0,
                    });
                }
            }

            if (aliments.length > 0) {
                rations.push({
                    diet6Id,
                    knownPatient: Object.prototype.hasOwnProperty.call(
                        diet6IndexById,
                        diet6Id
                    ),
                    plan: {
                        "Petit-Déjeuner": [],
                        Déjeuner: aliments,
                        Goûter: [],
                        Dîner: [],
                        Collations: [],
                    },
                });
            }
        }
    }

    return {
        patients,
        consultationsPassees,
        consultationsFutures,
        documentsReferences,
        agenda,
        depenses,
        rations,
        rapportErreurs,
    };
}
