// Página pública da planta: é para cá que as imagens dos e-mails levam (PAGINA_PLANTA em js/domain/email_visual.js).
import { plantaViva } from "../js/ui/planta_viva.js";

document.getElementById("planta").replaceChildren(plantaViva({ passeio: true }));
