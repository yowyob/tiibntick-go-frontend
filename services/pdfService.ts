import { translate } from '@/lib/i18n/global'
/**
 * @file services/pdfService.ts
 * @description Generates a professional delivery receipt matching the official design.
 */

const APP_NAME = "TiiBnTick";
const BRAND_ORANGE = [249, 115, 22]; // RGB for #F97316

export const pdfService = {
    generateBordereauPDF: async (
        allData: any,
        trackingNumber: string,
        totalPrice: number,
        operatorFee: number,
        selectedMethod: string,
    ) => {
        try {
            // jspdf et qrcode ne sont chargés qu'au moment de produire le bordereau, pas avec la page.
            const { default: jsPDF } = await import("jspdf");
            const { default: OriginalQRCode } = await import("qrcode");
            const pdf = new jsPDF("p", "mm", "a4");
            const pageWidth = pdf.internal.pageSize.getWidth();
            const margin = 15;
            let y = 20;

            // --- HELPER FUNCTIONS ---
            const addSectionTitle = (title: string) => {
                pdf.setFontSize(12);
                pdf.setFont("helvetica", "bold");
                pdf.setTextColor(45, 55, 72);
                pdf.text(title, margin, y);
                y += 2;
                pdf.setDrawColor(45, 55, 72);
                pdf.setLineWidth(0.5);
                pdf.line(margin, y, pageWidth - margin, y);
                y += 8;
            };

            const addGridField = (
                label: string,
                value: string,
                x: number,
                yPos: number,
            ) => {
                pdf.setFontSize(9);
                pdf.setFont("helvetica", "bold");
                pdf.setTextColor(0, 0, 0);
                pdf.text(`${label}: `, x, yPos);

                pdf.setFont("helvetica", "normal");
                pdf.setTextColor(60, 60, 60);
                const valueX = x + pdf.getTextWidth(`${label}: `) + 1;
                pdf.text(String(value || translate('freelancer.n_a')), valueX, yPos);
            };

            const addGridFieldForLongText = (
                label: string,
                value: string,
                x: number,
                yPos: number,
                maxWidth: number,
            ) => {
                pdf.setFontSize(9);
                pdf.setFont("helvetica", "bold");
                pdf.setTextColor(0, 0, 0);
                pdf.text(`${label}:`, x, yPos);

                pdf.setFont("helvetica", "normal");
                pdf.setTextColor(60, 60, 60);

                const labelWidth = pdf.getTextWidth(`${label}: `);
                const valueX = x + labelWidth + 2;
                const availableWidth = maxWidth - labelWidth - 5;

                // Split text to fit width
                const lines = pdf.splitTextToSize(
                    String(value || translate('freelancer.n_a')),
                    availableWidth,
                );
                pdf.text(lines, valueX, yPos);

                // Return height consumed: (number of lines * line height) + padding
                return lines.length * 4.5;
            };


            // --- 1. HEADER (Logo & QR Code) ---
            // Logo (Text based)
            pdf.setFontSize(22);
            pdf.setFont("helvetica", "bold");
            pdf.setTextColor(BRAND_ORANGE[0], BRAND_ORANGE[1], BRAND_ORANGE[2]);
            pdf.text(APP_NAME, margin, y);

            // Slogan
            y += 6;
            pdf.setFontSize(9);
            pdf.setFont("helvetica", "normal");
            pdf.setTextColor(120, 120, 120);
            pdf.text(translate('services.pdfservice.votre_solution_de_livraison_de'), margin, y);

            // QR Code (Top Right)
            const qrDataURL = await OriginalQRCode.toDataURL(trackingNumber, {
                margin: 1,
            });
            const qrSize = 30;
            pdf.addImage(
                qrDataURL,
                "PNG",
                pageWidth - margin - qrSize,
                12,
                qrSize,
                qrSize,
            );

            // Receipt Title & Meta
            pdf.setTextColor(0, 0, 0);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(11);
            pdf.text(translate('services.pdfservice.bordereau_d_expedition'), pageWidth - margin - 32, 17, {
                align: "right",
            });

            pdf.setFontSize(8);
            pdf.setFont("helvetica", "normal");
            pdf.text(`N°: ${trackingNumber}`, pageWidth - margin - 32, 21, {
                align: "right",
            });
            pdf.text(
                `Date: ${new Date().toLocaleDateString("fr-FR")}`,
                pageWidth - margin - 32,
                25,
                { align: "right" },
            );

            y += 25;

            // --- 2. INTERVENANTS ---
            addSectionTitle("Intervenants");
            const startYInter = y;
            const colWidth = pageWidth / 2 - margin - 5; // Define a safe boundary for each column

            // Column 1: Sender
            let senderY = startYInter;
            senderY +=
                addGridFieldForLongText(
                    translate('expedition.paymentstepexpedition.expediteur'),
                    allData.senderName || `${allData.senderLastName || ''} ${allData.senderFirstName || ''}`.trim(),
                    margin,
                    senderY,
                    colWidth,
                ) + 2;
            senderY +=
                addGridFieldForLongText(
                    translate('admin.telephone'),
                    allData.senderPhone,
                    margin,
                    senderY,
                    colWidth,
                ) + 2;
            senderY +=
                addGridFieldForLongText(
                    translate('services.pdfservice.depot'),
                    allData.departurePointName,
                    margin,
                    senderY,
                    colWidth,
                ) + 2;

            let recipientY = startYInter;
            const col2X = pageWidth / 2 + 5;
            recipientY +=
                addGridFieldForLongText(
                    "Destinataire",
                    allData.recipientName || `${allData.recipientFirstName || ''} ${allData.recipientLastName || ''}`.trim() || translate('freelancer.n_a'),
                    col2X,
                    recipientY,
                    colWidth,
                ) + 2;
            recipientY +=
                addGridFieldForLongText(
                    translate('admin.telephone'),
                    allData.recipientPhone,
                    col2X,
                    recipientY,
                    colWidth,
                ) + 2;
            recipientY +=
                addGridFieldForLongText(
                    "Point de Retrait",
                    allData.arrivalPointName,
                    col2X,
                    recipientY,
                    colWidth,
                ) + 2;

            y = Math.max(senderY, recipientY) + 5;

            // --- 3. DÉTAILS DU COLIS ---
            addSectionTitle(translate('livraison.id.suivi.details_du_colis'));
            const startYPackage = y;

            // We calculate Designation height first
            const designHeight = addGridFieldForLongText(translate('freelancer.designation'), allData.designation, margin, y, 120);
            y += designHeight + 2; // Move Y down by the height of the designation

            y += addGridFieldForLongText('Poids', `${allData.weight} kg`, margin, y, 120) + 2;

            let caracteristiques = [];
            if (allData.isFragile) caracteristiques.push("Fragile");
            if (allData.isPerishable) caracteristiques.push(translate('expedition.formulairecolisexpedition.perissable'));
            const specHeight = addGridFieldForLongText(translate('services.pdfservice.specificites'), caracteristiques.join(', ') || translate('services.pdfservice.aucune'), margin, y, 120);

            // Handle Image (Fixed position relative to start of section)
            if (allData.photo) {
                try {
                    pdf.addImage(allData.photo, 'JPEG', pageWidth - margin - 50, startYPackage, 50, 40);
                } catch (e) {
                    console.error("PDF Image error", e);
                }
            }
            y = Math.max(y + specHeight + 10, startYPackage + 45);

            // --- 4. RÉCAPITULATIF FINANCIER ---
            // Mode devis : aucun prix n'est connu à l'envoi (les livreurs le proposeront) — on n'imprime pas un faux « 0 FCFA ».
            if (!allData.noPrice) {
                addSectionTitle(translate('services.pdfservice.recapitulatif_financier'));

                const addFinanceRow = (label: string, value: number, isBold = false) => {
                    pdf.setFont("helvetica", isBold ? "bold" : "normal");
                    pdf.setFontSize(isBold ? 11 : 9);
                    pdf.setTextColor(0, 0, 0);
                    pdf.text(label, margin, y);
                    pdf.text(`${value.toLocaleString()} FCFA`, pageWidth - margin, y, {
                        align: "right",
                    });
                    y += 6;
                };

                addFinanceRow(translate('expedition.paymentstepexpedition.cout_de_base'), allData.basePrice || 0);
                addFinanceRow("Frais de trajet", allData.travelPrice || 0);
                if (operatorFee > 0) addFinanceRow("Frais transaction", operatorFee);

                y += 2;
                pdf.setDrawColor(200, 200, 200);
                pdf.line(margin, y, pageWidth - margin, y);
                y += 8;

                const totalLabel =
                    selectedMethod === "recipient"
                        ? translate('services.pdfservice.total_a_payer_par_le')
                        : translate('services.pdfservice.total_paye_par_l_expediteur');
                addFinanceRow(totalLabel, totalPrice, true);
            }

            y += 20;

            // --- 5. SIGNATURES ---
            addSectionTitle("Signature");
            const sigY = y + 5;

            // Client Header
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(10);
            pdf.setTextColor(0, 0, 0);
            pdf.text("Client", margin + 20, sigY);
            pdf.setDrawColor(45, 55, 72);
            pdf.line(margin + 20, sigY + 1, margin + 31, sigY + 1); // Small underline

            // Agent Header
            pdf.text("Agent", pageWidth - margin - 35, sigY);
            pdf.line(
                pageWidth - margin - 35,
                sigY + 1,
                pageWidth - margin - 23,
                sigY + 1,
            );

            // Render actual client signature if exists
            if (allData.signatureUrl) {
                try {
                    pdf.addImage(
                        allData.signatureUrl,
                        "PNG",
                        margin + 15,
                        sigY + 2,
                        40,
                        20,
                    );
                } catch (e) {
                    console.error("Signature PDF Render Error:", e);
                    pdf.setFontSize(8);
                    pdf.setTextColor(200, 0, 0);
                    pdf.text("(Erreur de rendu signature)", margin + 15, sigY + 10);
                    pdf.setTextColor(0, 0, 0);
                }
            }

            y += 45;

            // --- 6. FOOTER ---
            const finalY = pdf.internal.pageSize.getHeight() - 10;
            pdf.setFontSize(7);
            pdf.setTextColor(150, 150, 150);
            pdf.setDrawColor(200, 200, 200);
            pdf.line(margin, finalY - 5, pageWidth - margin, finalY - 5);

            const timestamp = new Date().toLocaleString("fr-FR");
            pdf.text(translate('services.pdfservice.document_genere_le', { timestamp }), pageWidth / 2, finalY - 2, {
                align: "center",
            });
            pdf.text(
                translate('services.pdfservice.ce_document_fait_office_de', { APP_NAME }),
                pageWidth / 2,
                finalY + 1,
                { align: "center" },
            );

            // Save
            pdf.save(`Bordereau_${trackingNumber}.pdf`);
        } catch (error) {
            console.error("Erreur génération PDF: ", error);
        }
    },
};
