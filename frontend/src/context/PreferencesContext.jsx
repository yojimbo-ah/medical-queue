import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

const STORAGE_KEY = 'medqueue.preferences'

const englishTranslations = {
  Langue: 'Language',
  Thème: 'Theme',
  Clair: 'Light',
  Sombre: 'Dark',
  Français: 'French',
  'Votre temps compte.': 'Your time matters.',
  'La file, en toute simplicité': 'Your queue, made simple',
  'Moins d’attente. Plus de sérénité.': 'Less waiting. More peace of mind.',
  'Réservez votre ticket à distance et suivez votre passage au cabinet, sans attendre sur place.':
    'Book your ticket remotely and follow your place in the clinic queue without waiting on site.',
  'Une expérience simple pour les patients et les équipes médicales.':
    'A simple experience for patients and medical teams.',
  'Nouveau patient': 'New patient',
  Bienvenue: 'Welcome back',
  'Créez votre compte': 'Create your account',
  'Connectez-vous': 'Sign in',
  'Inscrivez-vous avec votre e-mail et réservez directement votre visite.':
    'Sign up with your email and book your visit directly.',
  'Connectez-vous avec votre e-mail ou votre nom d’utilisateur.':
    'Sign in with your email or username.',
  'J’ai déjà un compte': 'I already have an account',
  'Créer un compte patient': 'Create a patient account',
  'Adresse e-mail ou nom d’utilisateur': 'Email address or username',
  'Adresse e-mail': 'Email address',
  'Mot de passe': 'Password',
  'Confirmer le mot de passe': 'Confirm password',
  'Se connecter': 'Sign in',
  'Connexion…': 'Signing in…',
  'Connexion impossible. Réessayez.': 'Unable to sign in. Please try again.',
  'Choisissez un mot de passe solide d’au moins 8 caractères.':
    'Choose a strong password with at least 8 characters.',
  'Créer mon compte patient': 'Create my patient account',
  'Création du compte…': 'Creating account…',
  'Votre compte patient est créé directement, sans demande au cabinet.':
    'Your patient account is created directly, without a clinic request.',
  'Les deux mots de passe ne correspondent pas.': 'The passwords do not match.',
  'La création du compte a échoué. Réessayez.': 'Account creation failed. Please try again.',
  'Réserver une visite': 'Book a visit',
  Réserver: 'Book',
  'Mes tickets': 'My tickets',
  Tickets: 'Tickets',
  'Paramètres du compte': 'Account settings',
  Compte: 'Account',
  'File d’attente': 'Queue',
  File: 'Queue',
  'Accès aux cabinets': 'Clinic access',
  Cabinets: 'Clinics',
  'Tableau médecin': 'Doctor dashboard',
  'Mon cabinet & équipe': 'My clinic & team',
  'Profil médical': 'Medical profile',
  'MENU MÉDECIN': 'DOCTOR MENU',
  'MENU SECRÉTARIAT': 'SECRETARY MENU',
  'Mon cabinet et mon équipe': 'My clinic and team',
  'Gérez votre équipe, vos demandes et vos journées de consultation.':
    'Manage your team, requests, and consultation days.',
  'Votre espace de consultation': 'Your consultation workspace',
  'Pilotez vos journées, suivez la file et consultez les informations partagées par vos patients.':
    'Manage your days, follow the queue, and review information shared by your patients.',
  'Profil & sécurité': 'Profile & security',
  'Mettez à jour vos coordonnées et sécurisez votre compte.':
    'Update your contact details and secure your account.',
  'Votre suivi': 'Your queue updates',
  'Vos tickets, en un coup d’œil': 'Your tickets at a glance',
  'Suivez votre position et votre heure de passage estimée. La file s’actualise automatiquement.':
    'Track your queue position and estimated appointment time. The queue refreshes automatically.',
  'Actualisation automatique': 'Automatic updates',
  'Espace personnel': 'Personal space',
  'Vos paramètres': 'Your settings',
  'Gérez vos coordonnées et la sécurité de votre compte.':
    'Manage your contact details and account security.',
  'Espace patient': 'Patient workspace',
  'Prenez soin de votre temps': 'Make the most of your time',
  'Trouvez votre cabinet, choisissez votre médecin et réservez une place sans patienter sur place.':
    'Find your clinic, choose your doctor, and book without waiting on site.',
  'Simplement, à votre rythme': 'Simple, at your pace',
  'Préparez votre visite': 'Plan your visit',
  'Quelques étapes suffisent pour réserver votre passage.':
    'Just a few steps are needed to book your visit.',
  'Un peu de sérénité': 'A little peace of mind',
  'Vous avancez à votre rythme.': 'Move at your own pace.',
  'Votre ticket vous accompagne. Consultez votre position à tout moment, sans rester dans la salle d’attente.':
    'Your ticket stays with you. Check your position anytime without waiting in the reception room.',
  'Comment ça marche ?': 'How does it work?',
  'Choisissez un cabinet': 'Choose a clinic',
  'Trouvez votre médecin': 'Find your doctor',
  'Choisissez une journée et un motif': 'Choose a day and visit reason',
  'Suivez votre ticket depuis votre espace': 'Track your ticket from your workspace',
  'Votre réseau professionnel': 'Your professional network',
  'Rejoignez une équipe ou gérez les demandes d’accès de votre cabinet.':
    'Join a team or manage access requests for your clinic.',
  'Espace médecin': 'Doctor workspace',
  'Espace secrétariat': 'Secretary workspace',
  'La file, sous contrôle': 'Your queue, under control',
  'Gardez une vue claire sur les passages et accompagnez chaque patient au bon moment.':
    'Keep track of appointments and support each patient at the right time.',
  'Mise à jour en direct': 'Live updates',
  'MENU PRINCIPAL': 'MAIN MENU',
  'Votre espace est prêt': 'Your workspace is ready',
  'Vos informations restent protégées.': 'Your information stays protected.',
  'Une expérience plus humaine, chaque jour.': 'A more human experience, every day.',
  'Ouvrir les paramètres du compte': 'Open account settings',
  'Ouvrir le menu': 'Open navigation menu',
  'Fermer le menu': 'Close navigation menu',
  'Mon compte': 'My account',
  Déconnexion: 'Sign out',
  'Votre temps compte. Prenez soin de vous.': 'Your time matters. Take care of yourself.',
  'En attente': 'Waiting',
  Appelé: 'Called',
  'En consultation': 'In consultation',
  Terminé: 'Completed',
  Absent: 'Absent',
  Contrôle: 'Follow-up',
  Consultation: 'Consultation',
  Urgence: 'Emergency',
  'Contrôle · 10 min': 'Follow-up · 10 min',
  'Consultation · 20 min': 'Consultation · 20 min',
  'Urgence · prioritaire': 'Emergency · priority',
  'En cours de calcul': 'Calculating…',
  'Impossible de charger votre compte.': 'Unable to load your account.',
  'Vos informations ont été enregistrées.': 'Your information has been saved.',
  'La mise à jour du profil a échoué.': 'Profile update failed.',
  'Choisissez une image avant de continuer.': 'Choose an image before continuing.',
  'Votre photo de profil a été mise à jour.': 'Your profile photo has been updated.',
  'Le téléversement de la photo a échoué.': 'Photo upload failed.',
  'Votre photo a été supprimée.': 'Your photo has been removed.',
  'La suppression de la photo a échoué.': 'Photo removal failed.',
  'La confirmation ne correspond pas au nouveau mot de passe.':
    'The confirmation does not match the new password.',
  'Votre mot de passe a été modifié.': 'Your password has been changed.',
  'Le changement de mot de passe a échoué.': 'Password change failed.',
  'Chargement de votre compte…': 'Loading your account…',
  'Votre espace personnel': 'Your personal space',
  'Compte MedQueue': 'MedQueue account',
  'Gardez vos coordonnées à jour et protégez votre compte. Votre rôle et votre identifiant restent gérés en toute sécurité.':
    'Keep your contact details up to date and protect your account. Your role and username are managed securely.',
  Profil: 'Profile',
  'Vos coordonnées': 'Your contact details',
  'Ces informations vous aident à garder votre compte à jour.':
    'This information helps keep your account up to date.',
  'Photo de profil': 'Profile photo',
  'JPEG, PNG ou WebP · 5 Mo maximum · stockée sur Cloudinary.':
    'JPEG, PNG, or WebP · 5 MB maximum · stored on Cloudinary.',
  'Choisir une photo de profil': 'Choose a profile photo',
  'Envoi…': 'Uploading…',
  'Mettre à jour la photo': 'Update photo',
  Supprimer: 'Remove',
  Prénom: 'First name',
  Nom: 'Last name',
  'Date de naissance': 'Date of birth',
  'Téléphone (facultatif)': 'Phone (optional)',
  'Conditions médicales (facultatif)': 'Medical conditions (optional)',
  'Ajoutez uniquement les informations que vous souhaitez conserver dans votre profil privé.':
    'Only add information you want to keep in your private profile.',
  'Privées par défaut. Vous choisirez séparément si elles sont partagées pour chaque ticket.':
    'Private by default. You can separately choose whether to share them for each ticket.',
  'Nom d’utilisateur': 'Username',
  'Enregistrement…': 'Saving…',
  'Enregistrer les changements': 'Save changes',
  Sécurité: 'Security',
  'Changer le mot de passe': 'Change password',
  'Choisissez un mot de passe long et difficile à deviner.':
    'Choose a long password that is difficult to guess.',
  'Mot de passe actuel': 'Current password',
  'Nouveau mot de passe': 'New password',
  'Confirmer le nouveau mot de passe': 'Confirm new password',
  'Mise à jour…': 'Updating…',
  'Mettre à jour le mot de passe': 'Update password',
  Cabinet: 'Clinic',
  Médecin: 'Doctor',
  'Votre visite': 'Your visit',
  'Recherchez par nom, ville ou adresse.': 'Search by name, city, or address.',
  'Rechercher un cabinet': 'Search clinics',
  'Aucun cabinet trouvé': 'No clinics found',
  'Aucun cabinet approuvé ne correspond à cette recherche. Essayez un autre nom ou une autre ville.':
    'No approved clinics match your search. Try another name or city.',
  'Recherche des cabinets…': 'Searching clinics…',
  'Impossible de rechercher les cabinets.': 'Unable to search clinics.',
  'Impossible de charger les médecins.': 'Unable to load doctors.',
  'Impossible de charger les disponibilités.': 'Unable to load availability.',
  'La réservation a échoué. Réessayez.': 'Booking failed. Please try again.',
  'C’est réservé': 'You’re booked',
  'Votre ticket est prêt.': 'Your ticket is ready.',
  'Vous pouvez suivre votre place dans la file et consulter sa mise à jour depuis votre espace.':
    'You can track your place in the queue and view updates from your workspace.',
  'Numéro de ticket': 'Ticket number',
  'Passage estimé': 'Estimated appointment',
  'Position dans la file': 'Queue position',
  'Voir mon ticket': 'View my ticket',
  'Réserver une autre visite': 'Book another visit',
  'Étapes de réservation': 'Booking steps',
  'Ex. Alger, Cabinet El Amal': 'E.g. Algiers, El Amal Clinic',
  'Aucun médecin disponible': 'No doctors available',
  'Aucun médecin approuvé ne correspond à votre recherche dans ce cabinet.':
    'No approved doctors in this clinic match your search.',
  'Les médecins affichés exercent dans le cabinet sélectionné.':
    'The listed doctors practice at the selected clinic.',
  'Rechercher un médecin dans ce cabinet': 'Search doctors at this clinic',
  'Nom ou spécialité': 'Name or specialty',
  'Chargement des médecins…': 'Loading doctors…',
  'Médecin choisi ✓': 'Doctor selected ✓',
  'Choisissez une journée et le motif de votre passage.':
    'Choose a day and the reason for your visit.',
  'Chargement des disponibilités…': 'Loading availability…',
  'Aucune journée ouverte': 'No open days',
  'Ce médecin n’a pas encore ouvert de file pour aujourd’hui. Vous pourrez réserver dès qu’une journée sera disponible.':
    'This doctor has not opened a queue for today yet. You can book as soon as a day is available.',
  'Journée de consultation': 'Consultation day',
  'Motif de visite': 'Reason for visit',
  'Pour un suivi ou une visite de contrôle.': 'For a follow-up or routine check-up.',
  'Pour une nouvelle consultation médicale.': 'For a new medical consultation.',
  'Passe avant les autres tickets en attente.': 'Placed ahead of other waiting tickets.',
  'Prioritaire · 20 min': 'Priority · 20 min',
  'En cas d’urgence vitale, contactez immédiatement les services d’urgence locaux.':
    'For a life-threatening emergency, contact local emergency services immediately.',
  'Vérification de vos informations médicales…': 'Checking your medical information…',
  'Partager mes conditions médicales pour ce ticket (facultatif)':
    'Share my medical conditions for this ticket (optional)',
  'Seul le médecin choisi pour cette visite pourra les voir. Le partage reste désactivé si vous ne cochez pas cette case.':
    'Only the doctor selected for this visit can see them. They remain private unless you check this box.',
  'Impossible de vérifier vos informations médicales. Vous pouvez réserver sans les partager ; rechargez cette page pour réessayer.':
    'Unable to check your medical information. You can book without sharing it; reload this page to try again.',
  'Le partage est facultatif. Ajoutez vos informations médicales dans les paramètres du compte pour pouvoir les partager avec le médecin de ce ticket.':
    'Sharing is optional. Add your medical information in account settings to share it with this ticket’s doctor.',
  'paramètres du compte': 'account settings',
  'Réservation…': 'Booking…',
  'Confirmer mon ticket': 'Confirm my ticket',
  'Actualisation automatique toutes les 15 secondes.': 'Automatically refreshes every 15 seconds.',
  'Historique conservé · actualisation toutes les 15 secondes.':
    'Ticket history is retained · refreshes every 15 seconds.',
  'Filtres de tickets': 'Ticket filters',
  'État du ticket': 'Ticket status',
  'Tous les états': 'All statuses',
  'À partir du': 'From date',
  'Jusqu’au': 'To date',
  'Nom du médecin': 'Doctor name',
  Rechercher: 'Search',
  Effacer: 'Clear',
  'Aucun ticket correspondant': 'No matching tickets',
  'Essayez de modifier ou d’effacer les filtres de recherche.':
    'Try changing or clearing your search filters.',
  'ticket trouvé': 'ticket found',
  'tickets trouvés': 'tickets found',
  'Visite du': 'Visit date:',
  Actualiser: 'Refresh',
  'Aucun ticket pour le moment': 'No tickets yet',
  'Réservez une place dans la file pour suivre votre position et votre heure de passage estimée.':
    'Book a place in the queue to track your position and estimated appointment time.',
  'Référence du ticket': 'Ticket reference',
  'Partage des informations médicales': 'Medical information sharing',
  'Le médecin associé à ce ticket peut consulter vos notes médicales.':
    'The doctor assigned to this ticket can view your medical notes.',
  'Vos notes restent privées pour ce ticket.': 'Your notes remain private for this ticket.',
  'Ne plus partager': 'Stop sharing',
  'Partager avec mon médecin': 'Share with my doctor',
  'Impossible de modifier le partage médical.': 'Unable to update medical sharing.',
  'Impossible de récupérer vos tickets.': 'Unable to load your tickets.',
  'Recherche de vos tickets…': 'Loading your tickets…',
  'Cette action est réservée à l’équipe du cabinet.': 'This action is restricted to clinic staff.',
  'Ce ticket ou cette journée n’est plus disponible.': 'This ticket or day is no longer available.',
  'Le ticket a changé d’état. Actualisez la file.': 'The ticket changed state. Refresh the queue.',
  'Le serveur a rencontré un problème. La file est conservée, réessayez.':
    'The server encountered a problem. The queue is unchanged; please try again.',
  'Action impossible. Vérifiez les informations et réessayez.':
    'Action failed. Check the information and try again.',
  'Patient appelé.': 'Patient called.',
  'Consultation démarrée.': 'Consultation started.',
  'Consultation terminée.': 'Consultation completed.',
  'Patient marqué absent.': 'Patient marked absent.',
  'Délai ajouté à la file.': 'Delay added to the queue.',
  Position: 'Position',
  'Heure estimée': 'Estimated time',
  Retard: 'Delay',
  'Informations médicales partagées': 'Shared medical information',
  'Informations médicales partagées par le patient': 'Medical information shared by the patient',
  'Appeler le patient': 'Call patient',
  'Démarrer la consultation': 'Start consultation',
  'Marquer absent': 'Mark absent',
  'Terminer la consultation': 'Complete consultation',
  'Ajouter un délai en minutes': 'Add a delay in minutes',
  'Ajouter un délai': 'Add delay',
  'Impossible de charger les journées du cabinet.': 'Unable to load clinic days.',
  'Impossible de charger vos cabinets.': 'Unable to load your clinics.',
  'Impossible d’actualiser la file.': 'Unable to refresh the queue.',
  'Impossible de charger les médecins du cabinet.': 'Unable to load clinic doctors.',
  'Journée du {date} ouverte.': 'Day {date} opened.',
  'Impossible d’ouvrir cette journée.': 'Unable to open this day.',
  'Espace équipe': 'Team workspace',
  'Gestion de la file': 'Queue management',
  'Actualisation toutes les 8 secondes': 'Refreshes every 8 seconds',
  'Chargement des cabinets et journées…': 'Loading clinics and days…',
  'Aucun cabinet associé': 'No clinic membership',
  'Rejoignez un cabinet ou envoyez une demande d’ouverture avant de créer une journée.':
    'Join a clinic or submit an opening request before creating a day.',
  'Aucun médecin': 'No doctors',
  'Journées de ce médecin': 'This doctor’s days',
  'Ouvrir la file aujourd’hui': 'Open the queue for today',
  'Ouverture…': 'Opening…',
  Ouvrir: 'Open',
  'Journée sélectionnée :': 'Selected day:',
  'Cabinet non associé': 'Unassigned clinic',
  ouverte: 'open',
  clôturée: 'closed',
  'En ce moment': 'Right now',
  'patient dans la file active': 'patient in the active queue',
  'patients dans la file active': 'patients in the active queue',
  'Patient en cours': 'Current patient',
  Aucun: 'None',
  'Chargement de la file…': 'Loading the queue…',
  'Aucune journée sélectionnée': 'No day selected',
  'Ouvrez une journée de consultation pour commencer à gérer les tickets.':
    'Open a consultation day to start managing tickets.',
  'La file est vide': 'The queue is empty',
  'Les nouveaux tickets apparaîtront ici automatiquement.':
    'New tickets will appear here automatically.',
  'Impossible de charger les accès aux cabinets.': 'Unable to load clinic access requests.',
  'Votre demande d’adhésion a été envoyée au cabinet.':
    'Your membership request was sent to the clinic.',
  'Impossible d’envoyer la demande d’adhésion.': 'Unable to send the membership request.',
  'Votre demande d’ouverture a été envoyée aux administrateurs.':
    'Your clinic opening request was sent to the administrators.',
  'Impossible d’envoyer la demande d’ouverture.': 'Unable to send the opening request.',
  'La demande a été acceptée.': 'The request was approved.',
  'La demande a été refusée.': 'The request was rejected.',
  'Impossible de traiter cette demande.': 'Unable to process this request.',
  'La photo principale du cabinet a été mise à jour.': 'The clinic cover photo has been updated.',
  'Impossible de mettre à jour la photo du cabinet.': 'Unable to update the clinic photo.',
  'La photo principale du cabinet a été supprimée.': 'The clinic cover photo was removed.',
  'Impossible de supprimer la photo du cabinet.': 'Unable to remove the clinic photo.',
  'La photo a été ajoutée à la galerie du cabinet.': 'The photo was added to the clinic gallery.',
  'Impossible d’ajouter cette photo à la galerie.': 'Unable to add this photo to the gallery.',
  'La photo a été supprimée de la galerie.': 'The photo was removed from the gallery.',
  'Impossible de supprimer cette photo.': 'Unable to remove this photo.',
  'Chargement des demandes de cabinet…': 'Loading clinic requests…',
  'Vos demandes et affiliations': 'Your requests and memberships',
  'Rejoindre un cabinet': 'Join a clinic',
  'Aucun cabinet approuvé à rejoindre pour le moment.': 'No approved clinics to join right now.',
  'Sélectionnez un cabinet': 'Select a clinic',
  'Votre spécialité': 'Your specialty',
  'Sélectionnez une spécialité': 'Select a specialty',
  'Envoyer la demande': 'Send request',
  'Ouvrir un cabinet': 'Open a clinic',
  'Les administrateurs examineront les informations et la justification avant approbation.':
    'Administrators will review the details and supporting statement before approval.',
  'Nom du cabinet': 'Clinic name',
  Adresse: 'Address',
  Ville: 'City',
  Spécialité: 'Specialty',
  'Expliquez votre demande': 'Describe your request',
  'Justificatif facultatif (PDF, PNG ou JPEG · 5 Mo maximum)':
    'Optional supporting document (PDF, PNG, or JPEG · 5 MB maximum)',
  'Soumettre aux administrateurs': 'Submit to administrators',
  'Mes demandes d’adhésion': 'My membership requests',
  'Vous n’avez pas encore envoyé de demande.': 'You have not sent a request yet.',
  Secrétariat: 'Secretary',
  Acceptée: 'Approved',
  Refusée: 'Rejected',
  'Justificatif transmis': 'Supporting document uploaded',
  'Sans justificatif': 'No supporting document',
  'Mes demandes d’ouverture': 'My clinic opening requests',
  'Aucune demande envoyée.': 'No requests sent.',
  'Photos du cabinet': 'Clinic photos',
  'Choisissez une image principale et ajoutez jusqu’à 8 photos visibles par les patients. JPEG, PNG ou WebP · 5 Mo maximum par image.':
    'Choose a cover image and add up to 8 photos visible to patients. JPEG, PNG, or WebP · 5 MB maximum per image.',
  'Cabinet à gérer': 'Clinic to manage',
  'Photo de profil du cabinet': 'Clinic cover photo',
  'Photo principale de': 'Cover photo for',
  'Aucune photo principale pour le moment.': 'There is no cover photo yet.',
  'Remplacer la photo': 'Replace photo',
  'Ajouter une photo': 'Add a photo',
  'Enregistrer la photo principale': 'Save cover photo',
  'Supprimer la photo principale': 'Remove cover photo',
  'Galerie du cabinet': 'Clinic gallery',
  'Supprimer la photo': 'Remove photo',
  Retirer: 'Remove',
  'La galerie est vide. Ajoutez quelques photos de votre cabinet.':
    'The gallery is empty. Add a few photos of your clinic.',
  'Ajouter une photo à la galerie': 'Add a photo to the gallery',
  'Ajouter à la galerie': 'Add to gallery',
  Rôle: 'Role',
  'Les préférences sont enregistrées sur cet appareil.': 'Preferences are saved on this device.',
  Préférences: 'Preferences',
  'Langue et apparence': 'Language and appearance',
  'Navigation principale': 'Main navigation',
  'Pages de l’espace': 'Workspace pages',
  Espace: 'Workspace',
  patient: 'patient',
  médecin: 'doctor',
  secrétariat: 'secretary',
  Bonjour: 'Hello',
  Photo: 'Photo',
  de: 'of',
  'Calcul…': 'Calculating…',
  Motif: 'Reason',
  'délai ajouté': 'delay added',
  'pour pouvoir les partager avec le médecin de ce ticket.':
    'so you can share it with this ticket’s doctor.',
  'Journée ouverte le': 'Queue opened for',
  'Aucune demande en attente': 'No pending requests',
  'Les nouvelles demandes d’adhésion apparaîtront ici.':
    'New membership requests will appear here.',
  Secrétaire: 'Secretary',
  'Sans spécialité': 'No specialty',
  'Demandes à traiter': 'Requests to review',
  Accepter: 'Approve',
  Refuser: 'Reject',
  'La journée du': 'The day of',
  'est ouverte.': 'is open.',
  'Photo de': 'Photo of',
  'Les préférences': 'Preferences',
}

const PreferencesContext = createContext(null)

function readPreferences() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}')
    return {
      language: stored.language === 'en' ? 'en' : 'fr',
      theme: stored.theme === 'dark' ? 'dark' : 'light',
    }
  } catch {
    return { language: 'fr', theme: 'light' }
  }
}

export function PreferencesProvider({ children }) {
  const [preferences, setPreferences] = useState(readPreferences)
  const { language, theme } = preferences

  useEffect(() => {
    document.documentElement.lang = language === 'fr' ? 'fr' : 'en'
    document.documentElement.dataset.theme = theme
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences))
    } catch {
      // Preferences still apply for the current page if browser storage is unavailable.
    }
  }, [language, preferences, theme])

  const setLanguage = useCallback((value) => {
    if (value !== 'fr' && value !== 'en') return
    setPreferences((current) => ({ ...current, language: value }))
  }, [])

  const setTheme = useCallback((value) => {
    if (value !== 'light' && value !== 'dark') return
    setPreferences((current) => ({ ...current, theme: value }))
  }, [])

  const t = useCallback(
    (text) =>
      typeof text === 'string' && language === 'en' ? englishTranslations[text] || text : text,
    [language],
  )

  const value = useMemo(
    () => ({
      ...preferences,
      setLanguage,
      setTheme,
      t,
      locale: language === 'fr' ? 'fr-DZ' : 'en-DZ',
    }),
    [preferences, setLanguage, setTheme, t, language],
  )

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}

export function usePreferences() {
  const context = useContext(PreferencesContext)
  if (!context) throw new Error('usePreferences must be used within PreferencesProvider')
  return context
}
