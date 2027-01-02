/*
The contents of this file are subject to the Common Public Attribution
License Version 1.0 (the "License"). You may not use this file except in
compliance with the License. You may obtain a copy of the License at
https://opensource.org/license/CPAL-1.0 or in LICENSE.md.
The License is based on the Mozilla Public License Version 1.1 but Sections
14 and 15 have been added to cover use of software over a computer network
and provide for limited attribution for the Original Developer. In addition,
Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an "AS IS" basis,
WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License
for the specific language governing rights and limitations under the License.
The Original Code is the original Flags & Foundries community edition
software and additions by Fatihilecs. Pre-existing WarFront.io code and
other third-party portions retain their own licenses.
The Initial Developer and Original Developer is Fatihilecs.
Portions created by Fatihilecs are Copyright (c) 2027 Fatihilecs.
All Rights Reserved.
*/
import {language} from "../../i18n/Locale";
import type {Medal} from "../../game/strategy/Medals";

function line(tr: string, en: string, de: string, es: string) {
	return {tr,en,de,es}[language];
}
export const collectionTitle = line("Başarımlar","Achievements","Erfolge","Logros");
export const unlocked = line("Başarım kazanıldı","Achievement unlocked","Erfolg freigeschaltet","Logro desbloqueado");
export const locked = line("Kilitli","Locked","Gesperrt","Bloqueado");
export const captions: Record<Medal,[string,string]> = {
	dice:[line("Kaderin Zarı","Roll of Fate","Schicksalswurf","Dado del destino"),
		line("Zarın seçtiği ülkeyle kazan.","Win with a country picked by the die.","Gewinne mit dem ausgewürfelten Land.","Gana con el país elegido por el dado.")],
	crown:[line("Tahtın Sahibi","Hold the Throne","Throninhaber","Dueño del trono"),
		line("En büyük orduyla tacı 60 saniye aralıksız taşı.","Hold the army crown for 60 consecutive seconds.","Halte die Armeekrone 60 Sekunden lang.","Mantén la corona del ejército 60 segundos seguidos.")],
	phoenix:[line("Küllerinden Doğan","From the Ashes","Aus der Asche","De las cenizas"),
		line("1.000 karoya ulaş. En geniş alanının %90’ını kaybettikten sonra eski büyüklüğüne dön.","Reach 1,000 tiles, lose 90% of your peak territory and regain its size.","Erreiche 1.000 Felder, verliere 90 % deiner größten Fläche und erreiche sie erneut.","Alcanza 1.000 casillas, pierde el 90 % de tu extensión máxima y recupérala.")],
	spark:[line("İlk Kıvılcım","First Spark","Erster Funke","Primera chispa"),
		line("İlk fabrikanı inşa et.","Build your first factory.","Baue deine erste Fabrik.","Construye tu primera fábrica.")],
	foundry:[line("Bayraklar ve Dökümhaneler","Flags & Foundries","Flaggen und Gießereien","Banderas y fundiciones"),
		line("Aynı anda 3 şehir, 3 fabrika ve 3 limana sahip ol.","Own 3 cities, 3 factories and 3 ports at once.","Besitze gleichzeitig je 3 Städte, Fabriken und Häfen.","Ten 3 ciudades, 3 fábricas y 3 puertos a la vez.")],
	chimney:[line("Tek Bacayla","One Smokestack","Ein Schornstein","Una chimenea"),
		line("Maç boyunca tam bir fabrika inşa ederek kazan.","Win after building exactly one factory.","Gewinne mit genau einer selbst gebauten Fabrik.","Gana tras construir una sola fábrica.")],
	pact:[line("İmzalar Atıldı","Signed and Sealed","Besiegelt","Pacto firmado"),
		line("İlk ittifakını kur.","Form your first alliance.","Schließe dein erstes Bündnis.","Forma tu primera alianza.")],
	deadline:[line("Son Saniyede","Just in Time","In letzter Sekunde","En el último segundo"),
		line("Bir ittifakı son 5 saniyesinde uzat.","Renew an alliance in its last 5 seconds.","Verlängere ein Bündnis in den letzten 5 Sekunden.","Renueva una alianza en sus últimos 5 segundos.")],
	wolf:[line("Yalnız Kurt","Lone Wolf","Einsamer Wolf","Lobo solitario"),
		line("Diplomasi açıkken hiç ittifak kurmadan bireysel maçı kazan.","Win a solo match with diplomacy on and no alliances.","Gewinne allein ohne Bündnis bei aktiver Diplomatie.","Gana en modo individual con diplomacia y sin alianzas.")],
	voyage:[line("İlk Sefer","Maiden Voyage","Jungfernfahrt","Primer viaje"),
		line("Bir ticaret gemin başka bir ülkenin limanına yük ulaştırsın.","Deliver goods by sea to a foreign port.","Liefere Waren per Schiff an einen fremden Hafen.","Entrega mercancías por mar a un puerto extranjero.")],
	rescue:[line("Eve Dönüş","Homeward Bound","Heimkehr","Vuelta a casa"),
		line("Hedef alınan nakliye gemini geri çağır ve askerlerini eve getir.","Recall a targeted transport and bring your troops home.","Rufe einen bedrohten Transport zurück und rette die Truppen.","Retira un transporte amenazado y salva a tus tropas.")],
	corridor:[line("Can Damarı","Lifeline","Lebensader","Vía vital"),
		line("Kuşatma açıkken kopan bölgeyi teslim olmadan karadan yeniden bağla.","With siege on, reconnect a pocket by land before it falls.","Verbinde bei aktiver Belagerung ein Gebiet vor der Kapitulation wieder über Land.","Con asedio activo, reconecta una región por tierra antes de que caiga.")],
};
