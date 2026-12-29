// Página pública "a casa responde": é para cá que as imagens dos e-mails levam (PAGINA_PLANTA em js/domain/email_visual.js).
import { casaResponde } from "../js/ui/casa_responde.js";

const abre = document.getElementById("abre");
document.getElementById("casa").replaceChildren(casaResponde({ passeio: true, aoMudar: (cena) => abre.classList.toggle("anoiteceu", cena !== "dia") }));
