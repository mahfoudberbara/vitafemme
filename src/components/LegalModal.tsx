import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

export type LegalDocType = 'privacy' | 'terms' | null;

interface Props {
  docType: LegalDocType;
  onClose: () => void;
}

export default function LegalModal({ docType, onClose }: Props) {
  const { language, t } = useApp();
  const isFr = language === 'fr';
  const year = new Date().getFullYear();

  return (
    <AnimatePresence>
      {docType && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={docType === 'privacy' ? t('legalPrivacyTitle') : t('legalTermsTitle')}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-[28px] bg-surface text-ink shadow-2xl border border-black/6 dark:border-white/10 overflow-hidden"
          >
            <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-black/6 dark:border-white/10 shrink-0">
              <div>
                <h2 className="text-xl font-bold text-ink">
                  {docType === 'privacy' ? t('legalPrivacyTitle') : t('legalTermsTitle')}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {isFr ? `Dernière mise à jour : ${year}` : `Last updated: ${year}`}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('close')}
                className="p-2 rounded-xl text-ink-muted hover:text-ink hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6 text-sm leading-relaxed text-ink-secondary">
              {docType === 'privacy' ? (
                isFr ? (
                  <>
                    <section className="space-y-2">
                      <h3 className="text-base font-bold text-ink">1. Données collectées</h3>
                      <p>
                        Lorsque vous vous connectez avec Google, VITA-FEMME enregistre uniquement votre identifiant de compte, nom affiché, adresse e-mail et photo de profil afin de créer votre espace personnel.
                      </p>
                      <p>
                        Les informations que vous choisissez de saisir (cycle menstruel, journal d’humeur et sommeil, hydratation, planning de repas, séances de sport, alarmes, objectifs d’épargne et budget) sont associées à votre compte privé.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h3 className="text-base font-bold text-ink">2. Utilisation et protection</h3>
                      <p>
                        Vos données servent exclusivement à afficher et synchroniser vos outils personnels. Les règles de sécurité Firestore limitent l’accès en lecture et écriture à votre seul compte authentifié. Vos données ne sont ni vendues ni partagées à des fins publicitaires.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h3 className="text-base font-bold text-ink">3. Traitement par IA</h3>
                      <p>
                        Lorsque vous demandez une analyse de repas, une photo de plat, une liste de courses, une séance personnalisée ou un conseil budget, le contenu concerné est transmis au serveur sécurisé de l’application afin de générer la réponse. Aucune clé API n’est exposée dans votre navigateur.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h3 className="text-base font-bold text-ink">4. Vos droits et préférences locales</h3>
                      <p>
                        Les préférences d’affichage (langue, devise, thème sombre et rappel d’hydratation) sont stockées localement dans votre navigateur. Vous pouvez exporter votre budget en CSV à tout moment, supprimer vos entrées et vous déconnecter depuis n’importe quel écran.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h3 className="text-base font-bold text-ink">5. Contact</h3>
                      <p>
                        Pour toute question concernant la confidentialité ou la suppression de votre compte, contactez l’éditeur : Berbara Mahfoudh (VITA-FEMME).
                      </p>
                    </section>
                  </>
                ) : (
                  <>
                    <section className="space-y-2">
                      <h3 className="text-base font-bold text-ink">1. Information we collect</h3>
                      <p>
                        When you sign in with Google, VITA-FEMME stores only your account identifier, display name, email address, and profile photo to create your personal space.
                      </p>
                      <p>
                        Information you choose to enter (cycle dates, mood and sleep notes, hydration logs, meal plans, workout history, alarms, savings goals, and budget entries) is tied strictly to your private account.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h3 className="text-base font-bold text-ink">2. How your data is used & protected</h3>
                      <p>
                        Your records are used only to power and sync your personal dashboard. Database security rules restrict read and write access to your signed-in account alone. We do not sell your personal, health, or financial information.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h3 className="text-base font-bold text-ink">3. AI-powered requests</h3>
                      <p>
                        When you request meal advice, photo meal scanning, a shopping list, a custom workout, or budget insights, the relevant request is sent through the app’s authenticated server route to generate your response. No API keys are exposed in your browser.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h3 className="text-base font-bold text-ink">4. Your choices & local storage</h3>
                      <p>
                        Display preferences (language, currency, dark mode, and hydration reminder toggle) are saved locally in your browser. You can export your budget history to CSV anytime, delete individual entries, and sign out from any screen.
                      </p>
                    </section>
                    <section className="space-y-2">
                      <h3 className="text-base font-bold text-ink">5. Contact</h3>
                      <p>
                        For privacy inquiries or account removal requests, contact the creator: Berbara Mahfoudh (VITA-FEMME).
                      </p>
                    </section>
                  </>
                )
              ) : isFr ? (
                <>
                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-ink">1. Objet du service</h3>
                    <p>
                      VITA-FEMME est une application web d’organisation personnelle (suivi du cycle, bien-être, sport, nutrition, rappels et gestion de budget) éditée par Berbara Mahfoudh.
                    </p>
                  </section>
                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-ink">2. Avertissement santé et finances</h3>
                    <p>
                      Les estimations de cycle, conseils sportifs, analyses nutritionnelles, estimations caloriques et suggestions budgétaires fournis par l’application (y compris via l’IA) ont un but informatif uniquement. Ils ne remplacent ni un avis médical professionnel, ni un diagnostic, ni un conseil financier certifié.
                    </p>
                  </section>
                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-ink">3. Compte utilisatrice</h3>
                    <p>
                      Vous êtes responsable de la confidentialité de votre compte Google utilisé pour accéder à l’application et de l’exactitude des données que vous saisissez.
                    </p>
                  </section>
                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-ink">4. Propriété intellectuelle</h3>
                    <p>
                      Le nom VITA-FEMME, la conception de l’interface, les visuels et les contenus originaux sont protégés. © {year} VITA-FEMME · Berbara Mahfoudh. Tous droits réservés.
                    </p>
                  </section>
                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-ink">5. Évolution du service</h3>
                    <p>
                      Ces conditions peuvent être mises à jour à mesure que de nouvelles fonctionnalités (dont d’éventuelles offres payantes) sont ajoutées. L’utilisation continue du service vaut acceptation des conditions en vigueur.
                    </p>
                  </section>
                </>
              ) : (
                <>
                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-ink">1. Service overview</h3>
                    <p>
                      VITA-FEMME is a personal wellness and daily planning web application (cycle tracking, fitness, nutrition, routines, and budget management) created by Berbara Mahfoudh.
                    </p>
                  </section>
                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-ink">2. Health & financial disclaimer</h3>
                    <p>
                      Cycle estimates, workout plans, nutritional tips, meal photo calorie estimates, and budget insights (including AI-generated suggestions) are provided for informational purposes only. They do not constitute medical advice, diagnosis, treatment, or certified financial advice.
                    </p>
                  </section>
                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-ink">3. Account responsibility</h3>
                    <p>
                      You are responsible for maintaining access to the Google account used to sign in and for the information you choose to record in the app.
                    </p>
                  </section>
                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-ink">4. Intellectual property</h3>
                    <p>
                      The VITA-FEMME name, interface design, imagery, and original content are protected. © {year} VITA-FEMME · Berbara Mahfoudh. All rights reserved.
                    </p>
                  </section>
                  <section className="space-y-2">
                    <h3 className="text-base font-bold text-ink">5. Updates</h3>
                    <p>
                      These terms may be updated as features expand, including if optional paid subscriptions are introduced. Continued use of the service indicates acceptance of the current terms.
                    </p>
                  </section>
                </>
              )}
            </div>

            <div className="px-6 py-4 border-t border-black/6 dark:border-white/10 flex justify-end shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:opacity-95 cursor-pointer"
              >
                {t('close')}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
