package org.wargames;

import java.util.Map;

/**
 * What can go wrong on a road or river, made for each leader of War of the Ring and The Iron
 * Throne. One die per march: on a 1, the leader's own trouble finds them partway. Always small.
 */
final class RoadTroubles {
    private RoadTroubles() {}

    /** One march in this many meets trouble. */
    static final int ONE_IN = 6;
    /** Movement points missing from the next turn. */
    static final int WEARY_POINTS = 3;

    static final String SLOW = "slow";
    static final String DIE = "die";
    static final String UNIT = "unit";
    static final String BURDEN = "burden";

    record Trouble(String title, String text, String cost) {}

    static Trouble of(TravelNetwork.Kind kind, String leader) {
        return (kind == TravelNetwork.Kind.RIVER ? RIVER : ROAD).getOrDefault(leader,
            new Trouble("A long delay", "Nothing on this journey goes to plan.", SLOW));
    }

    static String costText(String cost, boolean riskBattles) {
        return switch (cost) {
            case DIE -> riskBattles ? "−1 on your highest die in your next battle" : "One fewer die in your next battle";
            case UNIT -> "Lose 1 unit";
            case BURDEN -> "The Ring's burden grows by 1";
            default -> "Start your next turn with " + WEARY_POINTS + " fewer movement points";
        };
    }

    static final Map<String, Trouble> ROAD = Map.ofEntries(
        Map.entry("Frodo", new Trouble("Black Riders",
            "Hooves on the road behind you. The Ring wants to be found.", BURDEN)),
        Map.entry("Sam", new Trouble("A neighbour in need",
            "A farmer’s cart is stuck fast, and Sam won’t walk past it.", SLOW)),
        Map.entry("Merry", new Trouble("A better way round",
            "Merry is sure the map is wrong. It isn’t.", SLOW)),
        Map.entry("Pippin", new Trouble("Loose talk at the inn",
            "Pippin makes new friends and tells them everything. The enemy will be ready.", DIE)),
        Map.entry("Théoden", new Trouble("An old whisper",
            "Wormtongue’s counsel comes back to him on the road, and he doubts himself.", DIE)),
        Map.entry("Éowyn", new Trouble("Orders to turn back",
            "Riders bring word that she is to go home. Talking them round takes hours.", SLOW)),
        Map.entry("Éomer", new Trouble("Orc tracks",
            "He can’t leave raiders alone. The chase tires every horse.", DIE)),
        Map.entry("Aragorn", new Trouble("A ranger’s duty",
            "Travellers are under attack, and Aragorn stops to see them safe.", SLOW)),
        Map.entry("Gandalf", new Trouble("Spies of Isengard",
            "Crows have watched him all day. Saruman knows he is coming.", DIE)),
        Map.entry("Gimli", new Trouble("A matter of honour",
            "Someone at the toll gate insults Dwarves. The argument leaves bruises.", DIE)),
        Map.entry("Galadriel", new Trouble("The road to the Havens",
            "Some of her Elves meet kin bound for the West, and go with them.", UNIT)),
        Map.entry("Legolas", new Trouble("The cry of gulls",
            "He hears the Sea for the first time and can’t be hurried.", SLOW)),
        Map.entry("Arwen", new Trouble("Hunted riders",
            "The Nazgûl chase her to the next ford. Her escort is worn out.", DIE)),
        Map.entry("Khamûl", new Trouble("A false scent",
            "The Ring’s echo pulls him down the wrong lane.", SLOW)),
        Map.entry("Saruman", new Trouble("Trees by the roadside",
            "The trees weren’t there yesterday. Some of his Uruks don’t come back.", UNIT)),
        Map.entry("Sauron", new Trouble("Orcs fall out",
            "Two companies quarrel over plunder and draw knives.", UNIT)),
        Map.entry("Witch-king", new Trouble("Horses that refuse",
            "No living beast will carry him past the old Elvish stones.", SLOW)),
        Map.entry("Ned Stark", new Trouble("A plea for justice",
            "Villagers beg for a ruling, and Ned hears every one of them.", SLOW)),
        Map.entry("Robb Stark", new Trouble("The price of passage",
            "A lord who remembers a broken promise takes his toll in men.", UNIT)),
        Map.entry("Jon Snow", new Trouble("Wildlings on the road",
            "He lets them pass. His own men argue about it all night.", DIE)),
        Map.entry("Sansa Stark", new Trouble("A familiar face",
            "A friendly lord is selling news of her. The enemy is ready.", DIE)),
        Map.entry("Arya Stark", new Trouble("A name on the list",
            "She sees someone she has been looking for, and slips away for hours.", SLOW)),
        Map.entry("Bran Stark", new Trouble("A raven’s dream",
            "A vision takes him, and the column has to wait until he wakes.", SLOW)),
        Map.entry("Tywin Lannister", new Trouble("Outlaws at the gold wagons",
            "Raiders hit the baggage and cut down the guards.", UNIT)),
        Map.entry("Cersei Lannister", new Trouble("An angry crowd",
            "The road is lined with people shouting. Her guards are shaken.", DIE)),
        Map.entry("Jaime Lannister", new Trouble("Kingslayer",
            "A young knight wants to be famous, and Jaime can’t resist a duel.", DIE)),
        Map.entry("Tyrion Lannister", new Trouble("Arrested at an inn",
            "Someone accuses him of something. It takes a while to talk his way out.", SLOW)),
        Map.entry("Daenerys Targaryen", new Trouble("Breaker of chains",
            "She meets a slaver’s caravan and won’t move on until it is free.", SLOW)),
        Map.entry("Viserys Targaryen", new Trouble("Unpaid swords",
            "His sellswords ask for their wages. Some leave without them.", UNIT)),
        Map.entry("Stannis Baratheon", new Trouble("Short rations",
            "He won’t let his men forage, and some slip away hungry.", UNIT)),
        Map.entry("Shireen Baratheon", new Trouble("Closed gates",
            "A frightened town won’t let her in, so the escort goes the long way.", SLOW)),
        Map.entry("Davos Seaworth", new Trouble("An old customer",
            "A customs man remembers the smuggler and searches every cart.", SLOW)),
        Map.entry("Balon Greyjoy", new Trouble("Too far from the sea",
            "Ironborn hate marching. A few turn back for the ships.", UNIT)),
        Map.entry("Euron Greyjoy", new Trouble("A cruel captain",
            "His own crew fears him, and some run in the night.", UNIT)),
        Map.entry("Yara Greyjoy", new Trouble("Ships, not saddles",
            "Her crew can sail through anything. Horses are another matter.", SLOW)),
        Map.entry("Theon Greyjoy", new Trouble("Nobody trusts a turncloak",
            "His men mutter that he will change sides again.", DIE)),
        Map.entry("Olenna Tyrell", new Trouble("A broken wheel",
            "Her carriage loses a wheel, and she has views on the repair.", SLOW)),
        Map.entry("Mace Tyrell", new Trouble("A feast at every castle",
            "It would be rude to leave before the pudding.", SLOW)),
        Map.entry("Margaery Tyrell", new Trouble("The people’s favourite",
            "Crowds fill the road to meet her, and she greets them all.", SLOW)),
        Map.entry("Loras Tyrell", new Trouble("A friendly joust",
            "A roadside tourney is too tempting. He wins, and aches for it.", DIE)),
        Map.entry("Doran Martell", new Trouble("The gout",
            "The road is too much for him today. The litter has to stop.", SLOW)),
        Map.entry("Oberyn Martell", new Trouble("A Lannister insult",
            "He hears it through a tavern wall. The fight is short, but not free.", DIE)),
        Map.entry("Ellaria Sand", new Trouble("Talk of vengeance",
            "Her captains quarrel about who should pay for Dorne’s dead.", DIE)));

    static final Map<String, Trouble> RIVER = Map.ofEntries(
        Map.entry("Frodo", new Trouble("A hand in the dark",
            "Two pale eyes follow the boat on a floating log. The Ring grows heavy.", BURDEN)),
        Map.entry("Sam", new Trouble("Sam can’t swim",
            "He won’t let go of the side, so the boats keep to the shallows.", SLOW)),
        Map.entry("Merry", new Trouble("Fog on the water",
            "Merry’s shortcut goes round the wrong side of an island.", SLOW)),
        Map.entry("Pippin", new Trouble("Supper overboard",
            "Pippin rocks the boat, and the noise carries a long way.", DIE)),
        Map.entry("Théoden", new Trouble("Horses hate boats",
            "The horses panic on the rafts, and some riders turn for home with them.", UNIT)),
        Map.entry("Éowyn", new Trouble("Smoke on the bank",
            "Refugees are camped by the water, and she won’t pass until they are safe.", SLOW)),
        Map.entry("Éomer", new Trouble("Arrows from the reeds",
            "Orc archers are waiting at the bend, and he lands to answer them.", DIE)),
        Map.entry("Aragorn", new Trouble("The old kings",
            "Great stone kings rise from the water, and he stops to stand before them.", SLOW)),
        Map.entry("Gandalf", new Trouble("Watchers overhead",
            "A winged shadow crosses the moon. Something knows where he is.", DIE)),
        Map.entry("Gimli", new Trouble("Dwarves and deep water",
            "His mail is heavy, the boat is small, and his mood is worse.", DIE)),
        Map.entry("Galadriel", new Trouble("The current runs west",
            "The water speaks of the Sea, and some of her Elves follow it home.", UNIT)),
        Map.entry("Legolas", new Trouble("Gulls upriver",
            "White birds cry over the water, and he forgets the oars.", SLOW)),
        Map.entry("Arwen", new Trouble("The ford remembers",
            "She calls on the river for help, and it takes all her strength.", DIE)),
        Map.entry("Khamûl", new Trouble("Running water",
            "Ringwraiths fear it. He goes miles out of his way to find a bridge.", SLOW)),
        Map.entry("Saruman", new Trouble("The river fights back",
            "The Ents have broken a dam upstream, and his rafts are smashed.", UNIT)),
        Map.entry("Sauron", new Trouble("Elvish waters",
            "Something old in the river hates his servants, and takes a boat of them.", UNIT)),
        Map.entry("Witch-king", new Trouble("The flood",
            "The river rises against him in the shape of white horses.", DIE)),
        Map.entry("Ned Stark", new Trouble("A body in the water",
            "Ned stops to learn who it was, and to see them buried.", SLOW)),
        Map.entry("Robb Stark", new Trouble("River lords argue",
            "His bannermen can’t agree who goes first. Some go home instead.", UNIT)),
        Map.entry("Jon Snow", new Trouble("Thin ice",
            "It cracks under the first boats, and everyone is soaked and shaken.", DIE)),
        Map.entry("Sansa Stark", new Trouble("Eyes on the landing",
            "A boatman knows her face, and sells the news.", DIE)),
        Map.entry("Arya Stark", new Trouble("A ferryman’s debt",
            "He owes her something, and she means to collect it.", SLOW)),
        Map.entry("Bran Stark", new Trouble("Faces in the water",
            "He looks down into the river and is gone for hours.", SLOW)),
        Map.entry("Tywin Lannister", new Trouble("A holed barge",
            "Someone has sunk the pay barge, and the guards aboard are lost.", UNIT)),
        Map.entry("Cersei Lannister", new Trouble("Spoiled wine",
            "The casks have turned, and so has everyone’s temper.", DIE)),
        Map.entry("Jaime Lannister", new Trouble("A knight on the bridge",
            "He bars the river at a low bridge and asks for a duel. Jaime obliges.", DIE)),
        Map.entry("Tyrion Lannister", new Trouble("Stone men",
            "The boat drifts under a ruined bridge, and something drops from it.", DIE)),
        Map.entry("Daenerys Targaryen", new Trouble("The sick on the bank",
            "She won’t sail past them without bringing food and water.", SLOW)),
        Map.entry("Viserys Targaryen", new Trouble("A king doesn’t row",
            "He says so loudly, and some of the rowers leave.", UNIT)),
        Map.entry("Stannis Baratheon", new Trouble("An honest punishment",
            "He punishes a man for stealing bread, and other hungry men slip away.", UNIT)),
        Map.entry("Shireen Baratheon", new Trouble("A story to finish",
            "She is reading to the ferry children, and nobody wants to cast off.", SLOW)),
        Map.entry("Davos Seaworth", new Trouble("A patrol he used to dodge",
            "The river guard remember his sails, and search every boat.", SLOW)),
        Map.entry("Balon Greyjoy", new Trouble("Fresh water",
            "Ironborn call it a ditch. Some turn back for the salt.", UNIT)),
        Map.entry("Euron Greyjoy", new Trouble("Man overboard",
            "He throws a sailor in for laughing. Others jump.", UNIT)),
        Map.entry("Yara Greyjoy", new Trouble("Too shallow",
            "Her longships are made for the sea, and they keep running aground.", SLOW)),
        Map.entry("Theon Greyjoy", new Trouble("Jeers from the bank",
            "People know him here, and his crew won’t look at him.", DIE)),
        Map.entry("Olenna Tyrell", new Trouble("Dreadful boatmen",
            "She dismisses the crew halfway, and lectures the new one.", SLOW)),
        Map.entry("Mace Tyrell", new Trouble("A pleasure barge",
            "He has brought musicians, and they need a bigger boat.", SLOW)),
        Map.entry("Margaery Tyrell", new Trouble("Flowers on the water",
            "Every village sends out boats to greet her.", SLOW)),
        Map.entry("Loras Tyrell", new Trouble("Armour and water",
            "He falls in, fully dressed for a joust.", DIE)),
        Map.entry("Doran Martell", new Trouble("Damp in the joints",
            "The river air makes his gout worse, and they have to land.", SLOW)),
        Map.entry("Oberyn Martell", new Trouble("A poisoned supper",
            "Someone else’s trick, this time. He is well by morning, mostly.", DIE)),
        Map.entry("Ellaria Sand", new Trouble("A quarrel at the oars",
            "Her captains take sides, and the boats drift apart.", DIE)));
}
