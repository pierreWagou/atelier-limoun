# Guide d'édition

Ce guide explique comment modifier le site de l'Atelier Limoun. Aucune compétence technique n'est nécessaire : tout se fait dans un navigateur web.

## Se connecter

1. Ouvrez [cms.atelierlimoun.fr](https://cms.atelierlimoun.fr) dans votre navigateur.
2. Connectez-vous avec l'adresse e-mail et le mot de passe qui vous ont été remis.

::: tip Besoin d'aide ?
Si vous avez oublié votre mot de passe ou rencontrez un problème de connexion, contactez Pierre.
:::

## La page d'accueil

La page d'accueil se modifie dans le menu **Home** (dans la barre latérale de gauche) :

- **Title** — le gros titre en haut de la page
- **Subtitle** — la phrase sous le titre
- **Hero Image** — la grande image d'ouverture
- **Intro** — le paragraphe de présentation (vous pouvez mettre du **gras** avec le bouton B)

Cliquez **Save** pour enregistrer, puis **Publish** pour mettre le site à jour.

## Ajouter une entrée à la galerie

Les entrées de la galerie (réalisations, créations) se gèrent dans le menu **Content** → **Galleries**.

### 1. Créer

Cliquez **Create new entry**.

### 2. Remplir

- **title** — le nom de l'entrée (ex : « Vase en grès émaillé »)
- **slug** — automatique à partir du titre, pas besoin d'y toucher
- **description** — une courte description qui apparaîtra sous le titre dans la liste
- **order** — un nombre qui classe les entrées : plus le nombre est petit, plus l'entrée apparaît en premier
- **coverImage** — l'image principale de l'entrée
- **gallery** — les photos supplémentaires (vous pouvez en ajouter plusieurs)

### 3. Ajouter des images

1. Cliquez sur le cadre d'image, puis **Select from the media library**.
2. Glissez vos photos dans la fenêtre (ou cliquez pour choisir un fichier).
3. Sélectionnez l'image voulue, puis confirmez.

::: tip Conseils photos
- Format paysage (horizontal) de préférence pour la couverture
- Des images nettes, d'au moins 1200 pixels de large
:::

### 4. Publier

L'entrée est d'abord un **brouillon** (Draft) : elle n'est pas visible sur le site.

Quand tout est prêt, cliquez **Publish**.

::: warning Attention
Tant que le bouton indique **Unpublish**, l'entrée est en ligne. S'il indique **Publish**, elle est encore invisible.
:::

## Les peintures de la galerie (salle « Peintures »)

Chaque peinture accrochée dans la galerie a sa propre entrée dans **Content** → **Paintings** — elle apparaît aussi dans le carrousel de la page Toiles :

- **title** — le titre affiché sur le cartel
- **type** — live (peint en direct le jour du mariage, icône palette) ou atelier (peint à l'atelier d'après photos, icône chevalet)
- **description** — le sous-titre du cartel
- **date** — au format MM/AA (ex : 09/26), affichée sur le cartel
- **image** — la photo de la peinture
- **wedding** — le mariage associé (facultatif) : sa date et son lieu s'affichent sur le cartel si la peinture n'a pas les siens

Les photos déjà présentes dans le dossier `toiles` de la médiathèque ont été transformées en entrées : retrouvez-les, complétez leur date, et supprimez celles que vous ne voulez pas voir dans la galerie. Pour ajouter une nouvelle peinture : déposez la photo dans la médiathèque, créez l'entrée, reliez l'image, remplissez titre et date, puis **Publish**.

## Les mariages et la papeterie

Dès qu'une pièce est publiée, la page Papeterie l'affiche dans son carrousel (avec le nom du mariage en sous-titre) ; tant qu'il n'y a aucune pièce, la page montre le carrousel du dossier `papeterie`. Chaque mariage est une entrée dans **Content** → **Weddings** : **title** (les noms des mariés), **date** (MM/AA), **place** (le lieu). Chaque pièce de papeterie est une entrée dans **Content** → **Papeterie** : choisissez le mariage, le **type** (faire-part, invitation, illustration, nom, menu, plan de table…), la photo, et un titre seulement si le nom du type ne suffit pas. Cliquez **Publish** sur les deux entrées.

Pour remplacer les photos du dossier par vos entrées, publiez chaque pièce au fur et à mesure.

## Modifier une page

Les pages classiques (comme « À propos ») se gèrent dans **Content** → **Pages**. Le fonctionnement est le même que pour les entrées de la galerie :

- **title** et **slug** pour le nom
- **navLabel** pour le nom dans le menu (facultatif — vide = utilise le titre)
- **content** pour le texte de la page (barre d'outils de mise en forme en haut)
- **heroImage** pour l'image d'ouverture (facultatif)

Pensez à **Publish** après chaque modification importante.

## Les prestations (Toiles et Papeterie)

Les pages **Toiles** et **Papeterie** se modifient dans **Content** → **Services** (cliquez sur l'entrée voulue) :

- **excerpt** — la courte description affichée sur la carte d'accueil
- **intro** — le texte de présentation sous le titre
- **heroImage** — l'image d'ouverture
- **folder** — le dossier de la médiathèque dont les photos défilent sur la page (laisser vide reprend le nom de la page)
- **showInGallery** — afficher aussi les photos de ce dossier dans la page Galerie (décocher pour les masquer de la galerie seulement)
- **steps** — les étapes du fonctionnement, dans l'ordre (cliquez **+** pour ajouter, glissez pour réordonner)
- **formules** — les cartes de prix : **name**, **description** (le texte et la liste du contenu), **price** (ex : « À partir de 120 € »), et une **image** facultative par formule
- **details** — les points pratiques sous les formules : un **titre** + un **texte** + une **image** facultative par point, dans l'ordre (cliquez **+** pour ajouter, glissez pour réordonner)

Cliquez **Save** puis **Publish** pour mettre le site à jour.

::: tip Vos annotations entre ~~tildes~~ restent privées
Tout ce que vous écrivez entre `~~double tildes~~` n'apparaît **pas** sur le site public — servez-vous-en pour vos notes (ex : ~~mettre photo ici~~).
:::

## La page d'accueil du site

Le haut de la page d'accueil vient de **Home** (menu de gauche) : titre, sous-titre, image d'ouverture et texte d'intro. Modifiez-la comme une page classique.

## Le logo du site

Le logo qui apparaît en haut de chaque page se choisit dans **Content** → **Global settings** → champ `logo` (le fichier est déjà dans la médiathèque). Cliquez **Save** puis **Publish**.

## Les témoignages du livre d'or

Les mots d'amour affichés sur le site viennent de **Content** → **Testimonials** (un par entrée) : **quote** (le texte), **author** (les prénoms + date, ex : « Julie et Thomas — décembre 2026 »), une **image** facultative (la photo du couple) et un champ **order** pour contrôler l'affichage. Cliquez **Save** puis **Publish** pour mettre le site à jour.

## La couverture du livre d'or

Les deux couvertures du livre viennent de la **médiathèque**, dossier `livre` : le fichier nommé exactement `front` habille le devant, celui nommé `back` le dos. Pour les changer, téléversez la nouvelle image dans ce dossier et donnez-lui exactement ce nom (clic droit sur le fichier → *Rename* si besoin) ; l'ancienne peut ensuite être supprimée. Ne renommez jamais autrement : le site ne reconnaît que ces deux noms.

## Les réseaux sociaux

Les icônes du pied de page se gèrent aussi dans **Content** → **Global settings** → **socialLinks** : choisissez le réseau (`instagram`, `facebook`, `pinterest`, `other`) et collez l'URL du profil. Cliquez **Save** puis **Publish**.

## Lire les messages du formulaire

Chaque envoi du formulaire de contact arrive dans votre boîte email **et** dans **Content Manager** → **Message de contact** : cliquez une entrée pour lire tous les champs. Ne supprimez que les spams évidents — le reste est votre carnet de prospects.

Le visiteur reçoit aussi un email de confirmation, envoyé à votre nom (`chloe@atelierlimoun.fr`) avec le récapitulatif de son message ; vous en recevez une copie dans votre boîte. Si le visiteur ne répond pas à cette confirmation, répondez à cette copie (**Répondre à tous**, retirez votre propre adresse du champ « À ») : votre réponse partira dans la même conversation. Les emails automatiques (confirmation et votre notification de nouvelle demande, envoyée depuis `notifications@atelierlimoun.fr`) peuvent se filtrer dans un dossier « Demandes du site ». L'objet et les textes de la confirmation se modifient dans **Content** → **Contact form**, dans l'objet « Email de confirmation » ; si vous les videz, plus aucun email n'est envoyé au visiteur. Dans la liste des messages, **notifiedAt** rempli signifie que votre email de notification est bien parti (vide = il a échoué, mais le message reste enregistré ici) ; **acknowledgedAt** dit la même chose pour l'email envoyé au visiteur.

## Prévisualiser une page

Le bouton **Preview** (en haut de la page d'édition) ouvre la page telle qu'elle est en ligne — pratique pour vérifier le résultat. Il fonctionne sur les brouillons comme sur les contenus publiés.

Astuce : modifiez, cliquez **Save** (reste un brouillon, le site ne bouge pas), vérifiez avec **Preview**, puis **Publish** quand c'est prêt. Seul **Publish** met le site à jour.

## Le site se met à jour tout seul

Après chaque publication, le site public se reconstruit automatiquement en **une minute environ**. Rafraîchissez la page [atelierlimoun.fr](https://atelierlimoun.fr) pour voir le résultat.

Si après 5 minutes rien n'a changé, contactez Pierre.

## Résumé

| Je veux… | Je vais dans… | Je clique sur… |
| --- | --- | --- |
| Modifier l'accueil | **Home** | Save (brouillon) puis Publish |
| Ajouter une entrée galerie | **Content** → **Galleries** → Create new entry | Publish |
| Cacher une entrée galerie | **Content** → **Galleries** → l'entrée | Unpublish |
| Modifier une page | **Content** → **Pages** → la page | Save (brouillon) puis Publish |
| Ajouter un témoignage | **Content** → **Testimonials** → Create new entry | Save puis Publish |
| Voir une page telle qu'elle est en ligne | le contenu (brouillon ou publié) → bouton **Preview** | (lecture seule, rien n'est publié) |
| Lire un message du formulaire | **Content Manager** → **Message de contact** → l'entrée | (lecture seule, rien à publier) |
