import { articlePath, guideArticles as summaries } from "./puppyGuideIndex.js";
import { balance, deliveryFees, firstExam, pickupWindow, seller } from "./puppyPolicy.js";
import { pickOrPass, reservationRule, waitlistTerm } from "./waitlistPolicy.js";

export { guidePath, guideMeta, articlePath, guideSchema } from "./puppyGuideIndex.js";

// Only guide routes and the static page generator need the article bodies.
const contents = {
  "goldendoodle-cavapoo-or-bernedoodle": {
    sections: [
      { id: "start-with-your-routine", title: "Start with your everyday routine", paragraphs: ["Who will be home during the day? Where will your puppy rest? How will you make room for toilet breaks, training, exercise and grooming? All three mixes need companionship and consistent care. A smaller puppy is not automatically a lower-maintenance puppy.", "Write down your non-negotiables, including any housing weight limit, travel plans and grooming budget. Then separate those needs from preferences such as color or a particular coat appearance."] },
      { id: "understand-the-mixes", title: "Understand the mix, then meet the puppy", items: ["Goldendoodle: Golden Retriever and Poodle ancestry. Ask about the energy, size and coat of this particular pairing rather than assuming every Goldendoodle will be alike.", "Cavapoo: Cavalier King Charles Spaniel and Poodle ancestry. Ask about the parents’ sizes, health screening and how the puppy responds to handling, new people and time apart.", "Bernedoodle: Bernese Mountain Dog and Poodle ancestry. Look closely at the specific parents and estimated adult range; the name alone does not tell you how large a puppy will become."], paragraphs: ["Ancestry offers context, not a guarantee of temperament, coat, health or adult size. Puppies in the same litter can differ, and early observations are one part of a picture that continues to develop with maturity, training and experience."] },
      { id: "plan-for-the-coat", title: "Make room for coat care", paragraphs: ["Wavy, curly and straighter coats can have different care needs. Ask for a practical brushing and professional-grooming plan for the puppy you are considering. Begin with gentle, short introductions to handling and grooming tools.", "No dog is guaranteed hypoallergenic. Lower shedding does not mean no allergens, and a mixed-breed puppy’s adult coat can change. If someone in your household has allergies, discuss the decision with their clinician. Meeting a dog can provide context, but it cannot promise future tolerance."], links: [{ label: "Explore coat traits", href: "/puppies/coat-traits" }, { label: "Understand doodle generations", href: "/puppies/doodle-generations" }] },
      { id: "ask-about-health", title: "Ask specific questions about health", paragraphs: ["Ask to see the parents’ relevant health-testing results and have the breeder explain what each result does and does not tell you. DNA testing and veterinary screening answer different questions. A clear result for one condition is not a promise that a puppy will never develop a health problem.", "Both sides of a mixed-breed puppy’s ancestry matter. Your veterinarian can help you understand the screening questions that are relevant to the parents and the ongoing care a puppy will need. Review the written agreement and health terms separately rather than treating a blog article as a guarantee."], links: [{ label: "Meet our parent dogs", href: "/parents" }, { label: "Read our frequently asked questions", href: "/process/faq" }] },
      { id: "choose-the-individual", title: "Choose the individual, not just the label", paragraphs: ["Tell us about your household, your experience with dogs, your size preferences and how a normal week looks. Ask what has actually been observed about a puppy’s play, recovery after a new experience and comfort with handling.", "Plan on supervising interactions with children and other pets, regardless of the mix you choose. Thoughtful introductions, reward-based training and an appropriate routine matter long after the first day home."], links: [{ label: "Browse available puppies", href: "/puppies/available" }, { label: "Explore upcoming litters", href: "/puppies/upcoming-litters" }, { label: "Ask us about family fit", href: "/contact" }] }
    ],
    takeaway: "Choose for the life you can offer a dog. Breed names are a starting point; the individual puppy, parents, care needs and your household are the real conversation."
  },
  "micro-and-mini-doodle-size-estimates": {
    sections: [
      { id: "ask-about-the-range", title: "Ask for the range behind the label", paragraphs: ["When you see words such as micro or mini, ask what they mean for that specific litter. Do not assume one breeder’s labels or weight ranges match another’s, or that the same label means the same thing across different mixes.", "Use the estimated adult-weight range on the relevant puppy or litter page as the starting point for a conversation. Those pages are where we keep current litter details. This guide does not create a new size category or replace a puppy’s individual estimate."], links: [{ label: "Compare our Goldendoodle sizes", href: "/puppies/goldendoodle-puppies" }, { label: "Compare Micro and Mini Bernedoodles", href: "/puppies/bernedoodle-puppies" }, { label: "See current litter details", href: "/puppies/current-litters" }] },
      { id: "what-informs-an-estimate", title: "What information is useful?", items: ["The adult weights and builds of both parents.", "The adult sizes of related dogs or previous puppies from the pairing, when that information is available.", "The puppy’s age and dated growth measurements, rather than one weight without context.", "How the estimate was made, how much uncertainty remains and whether the range has changed as the puppy grows."], paragraphs: ["Parents and relatives help provide context, but inheritance is not a simple average. A puppy may mature above or below the predicted range. Ask about uncertainty openly, especially if a specific maximum weight is essential for your home."] },
      { id: "growth-is-not-a-formula", title: "Growth does not follow one simple formula", paragraphs: ["Puppies grow at different rates. Smaller dogs generally reach adult size sooner than larger dogs, and mixed-breed growth can be harder to predict. A calculator or a rule that multiplies an early puppy weight should not be treated as a guarantee.", "Weight also tells only part of the story. Two adult dogs with similar weights can differ in height, body shape and the space they need in a carrier, crate or car. If travel is important, check the actual carrier and airline requirements rather than relying on a weight label alone."] },
      { id: "plan-with-flexibility", title: "Plan with a little room to grow", items: ["Choose adjustable equipment and recheck collar and harness fit regularly.", "Confirm any landlord, housing or travel limits before committing to a puppy. If an exact adult maximum is mandatory, an estimate may not be enough.", "Budget for routine veterinary care, food, grooming and equipment changes as your puppy grows.", "Ask about a crate or pen setup that fits the puppy safely now and can be adjusted over time."], paragraphs: ["A little flexibility makes the transition easier. Size is one part of fit alongside activity, care needs, temperament and the time you have available."] },
      { id: "support-healthy-growth", title: "Support healthy growth, not a target number", paragraphs: ["Feed an appropriate puppy diet and ask your veterinarian to guide portions, body-condition checks and any concerns about growth. Never restrict food to keep a puppy small or make a puppy fit a micro label.", "Bring feeding instructions and available growth records to your first veterinary visit. Your veterinarian can help distinguish normal variation from a concern and adjust the plan for your individual puppy."], links: [{ label: "Meet the parents", href: "/parents" }, { label: "Ask about a puppy’s estimate", href: "/contact" }] }
    ],
    takeaway: "Adult-size estimates are planning tools. An individual puppy may finish above or below the estimated range."
  },
  "new-puppy-checklist": {
    sections: [
      { id: "before-pickup", title: "Before pickup day", checklist: true, items: [firstExam, "Save the number and location of an emergency veterinary clinic.", "Confirm pickup or delivery details and plan a safe ride home.", "Ask for the current food, feeding routine and puppy-care instructions so the first days can stay familiar.", "Know which health, vaccination, deworming and microchip records you will receive.", "Puppy-proof cords, medicines, cleaners, small objects, unsafe plants and escape routes."], links: [{ label: "Review pickup & delivery", href: "/process/pickup-and-delivery" }, { label: "See what comes with your puppy", href: "/puppies/what-comes-with-your-puppy" }] },
      { id: "the-essentials", title: "The essentials to have ready", checklist: true, items: ["The puppy’s current food and washable food and water bowls.", "A correctly fitted collar or harness, identification and a leash.", "A comfortable rest area and a safely sized crate or exercise pen.", "A secure travel carrier or suitable vehicle restraint. Do not let the puppy roam loose in the car.", "Waste bags and a pet-safe enzymatic cleaner for accidents.", "Age-appropriate toys and safe chews, checked regularly for damage.", "Coat-appropriate grooming tools and a plan for gentle handling practice."], paragraphs: ["Check what is included with your puppy before buying duplicates. Choose equipment for the puppy’s current size and supervise new toys, chews and introductions to the crate or pen."] },
      { id: "first-days", title: "Keep the first days calm", paragraphs: ["Let your puppy explore a small, supervised area before opening up the whole house. Offer a predictable place to rest, and give children and visitors clear rules for gentle handling. Introduce other pets slowly and with supervision.", "Follow the feeding guidance you receive and ask your veterinarian before making major diet changes. Make room for frequent rest and toilet opportunities after waking, meals and play. Reward toileting in the right place; accidents are information that the routine needs adjusting, not a reason to punish."] },
      { id: "care-and-training", title: "Build a gentle care & training routine", paragraphs: ["Use short, reward-based practice for the behaviors you want, such as responding to a name, settling calmly and allowing gentle handling. Introduce alone time gradually in a safe space. A puppy is learning a new home, not testing your patience on purpose.", "Socialization means positive, manageable experiences, not meeting every person or dog. Introduce sounds, surfaces, people and handling at a pace the puppy can cope with, and give space when something is overwhelming.", "Do not assume socialization must wait until every vaccine is complete. Ask your veterinarian how to balance early positive experiences with local disease risk, which places to avoid and when an appropriate puppy class is suitable. Vaccination, parasite prevention, nutrition and health decisions should be tailored to your puppy."] },
      { id: "first-week-check-in", title: "Your first-week check-in", checklist: true, items: ["Review the puppy’s records and care plan with your veterinarian.", "Keep a simple note of meals, toilet breaks, rest and any questions.", "Check collar and harness fit as your puppy grows.", "Confirm microchip registration instructions and current contact information.", "Continue gentle brushing, handling and reward-based practice in short sessions.", "Ask for help early if you are worried about appetite, energy, vomiting, diarrhea or any other health change."], paragraphs: ["This checklist is a starting point, not a medical plan. If your puppy seems unwell, contact a veterinarian rather than waiting for a routine check-in or a reply to a website message."], links: [{ label: "Read our puppy FAQ", href: "/process/faq" }, { label: "Contact Red Ranch Dogs", href: "/contact" }] }
    ],
    takeaway: "A safe setup and a kind, predictable routine matter more than a perfect first week. Keep your veterinarian and your puppy’s individual care instructions at the center of the plan."
  },
  "what-to-ask-on-a-puppy-video-call": {
    sections: [
      {
        id: "watch-an-ordinary-moment",
        title: "Can I watch for a minute?",
        paragraphs: [
          "If the puppy is awake, ask the breeder to set the phone low so you can see the floor where the puppy usually plays. A familiar person or a favorite toy is plenty. Give the puppy a minute to sniff, play or settle. There’s no need to pose the puppy or make a sudden noise to see what happens.",
          "If you catch a nap, let the puppy sleep. Ask for a short clip later. Age, a recent meal, a busy morning or an unfamiliar room can all shape what you see. A few minutes on camera can’t tell you how big the puppy will grow, what their adult temperament will be or whether they’re healthy."
        ]
      },
      {
        id: "ask-about-daily-life",
        title: "What’s a normal day like for this puppy?",
        paragraphs: [
          "A puppy curled up beside someone might have just spent twenty minutes playing. The person who was there can fill you in. These are the questions I’d keep handy."
        ],
        items: [
          "“What does this puppy do after play winds down?”",
          "“How do they respond to everyday handling?”",
          "“What does a normal day here look like?”",
          "“What have you noticed several times, not just today?”"
        ]
      },
      {
        id: "talk-about-your-home",
        title: "Tell the breeder about a Tuesday at your house",
        paragraphs: [
          "Mention when people leave for work, when the kids come in, whether another pet lives there, and where the puppy could settle for a nap. A detail like “our older dog likes a quiet afternoon” gives the breeder something concrete to ask you about.",
          "If it’s convenient, ask to see a parent on the call or in a recent photo or video. You might ask, “How big are the parents now, and what size do you estimate for this puppy?” Ask which traits the breeder has observed in these dogs and which are still estimates for the pairing."
        ],
        links: [{ label: "Meet our parent dogs", href: "/parents" }]
      },
      {
        id: "ask-for-the-records",
        title: "Which records can I review?",
        paragraphs: [
          "Ask, “What health records come home with us, and which tests were done on the parents?” For the puppy, ask for the exam record and the dates of vaccinations and deworming. For each parent, ask to see the screening results and which dog each report belongs to.",
          "Bring the puppy’s records to your first veterinary visit. Your veterinarian can use that history and the disease risks where you live to help you choose early outings and ways to socialize your puppy. A video call gives you a chance to ask questions. Health records and a veterinary exam help answer questions the camera can’t."
        ]
      },
      {
        id: "before-you-hang-up",
        title: "What do we need to follow up on?",
        paragraphs: [
          "Before you hang up, read back the things you’re waiting on. Agree on who will send the records and written terms, and when you’ll talk again. If something is still on your mind, ask for the detail or clip that would help.",
          "If you’re discussing pickup, ask which dates and transport options are available. Write down the food the puppy eats, when they last go outside in the evening and what usually helps them settle. Those little details come in handy on the first night home."
        ],
        links: [
          { label: "Review pickup and delivery", href: "/process/pickup-and-delivery" },
          { label: "Use the new-puppy checklist", href: "/puppy-guide/new-puppy-checklist" },
          { label: "Ask Red Ranch a question", href: "/contact" }
        ]
      }
    ],
    takeaway: "When you look back at your notes, you should be able to picture one ordinary day with this puppy and know who to ask about anything that’s still unclear."
  },
  "what-happens-after-you-apply-for-a-puppy": {
    sections: [
      {
        id: "if-you-have-a-puppy-in-mind",
        title: "If you have a puppy in mind",
        paragraphs: [
          [
            "Start on ", { label: "Available Now", href: "/puppies/available" },
            ". Open the puppy’s page to see their photos and video when available, estimated adult size, price and go-home window. Then choose ",
            { strong: "Apply for [puppy’s name]" }, ". The form carries the puppy’s name over for you."
          ],
          "Not sure between two? Tell us which puppies caught your eye and what life looks like at your house. We can share what we’re seeing as they grow and help you compare them. A short video is a snapshot, not a personality test. What we see over several days is more useful than one sleepy clip."
        ]
      },
      {
        id: "if-youre-looking-ahead",
        title: "If you’re looking ahead",
        paragraphs: [[
          "If the breed, size or timing you want isn’t available today, look at our ",
          { label: "upcoming litters", href: "/puppies/upcoming-litters" },
          ". Before birth, we don’t know how many puppies there will be or what the mix of boys and girls will be. Ask us about joining the ",
          { label: "waitlist for your breed", href: "/process/application-and-waitlist" },
          `. ${pickOrPass}`
        ], waitlistTerm]
      },
      {
        id: "before-you-make-a-deposit",
        title: "Before you make a deposit",
        paragraphs: [
          "We’ll confirm the puppy is still available and make sure the posted go-home window works for you. If you’re traveling or need a different pickup date, bring that up before you reserve. Don’t assume we can hold a puppy beyond the posted window.",
          [
            "The reservation deposit is ", { strong: "$500 and nonrefundable" },
            `. It goes toward your puppy’s total. ${reservationRule}`
          ],
          seller,
          "Once you’ve reserved your puppy, we’ll start a group text with our team for updates and pickup questions."
        ]
      },
      {
        id: "get-ready-for-the-ride-home",
        title: "Get ready for the ride home",
        paragraphs: [
          balance,
          pickupWindow,
          deliveryFees,
          [
            "Pickup is in ", { strong: "Salado, Texas" },
            ". We’ll confirm your pickup details with you after you reserve. In the meantime, you can use our ",
            { label: "new-puppy checklist", href: "/puppy-guide/new-puppy-checklist" },
            " to get the basics ready without buying everything at once."
          ],
          [
            { strong: "Next step:" }, " ", { label: "See available puppies", href: "/puppies/available" },
            ". If a puppy catches your eye, apply from their page and tell us a little about your family."
          ]
        ]
      }
    ]
  },
  "first-ride-home": {
    sections: [
      {
        id: "set-up-the-back-seat",
        title: "Set up the back seat before you leave",
        paragraphs: [
          "Use a secured travel carrier or a vehicle harness that fits your puppy now. For a carrier, check that your puppy can stand, turn around and lie down comfortably. Set it up away from airbags, and follow the equipment instructions for securing it to your vehicle.",
          "If another adult is coming, they can sit near the puppy and let you know when it’s time to pull over. If you’re driving solo, park safely before checking on your puppy or reaching back."
        ]
      },
      {
        id: "pack-for-the-drive",
        title: "Pack one small bag for the drive",
        paragraphs: ["Keep it where you can reach it when you’re parked. A few things are worth having close by."],
        items: [
          "Water and a small bowl for stops.",
          "A leash, a properly fitted harness for outings and identification with your phone number.",
          "A spare towel, paper towels and waste bags for the inevitable mess.",
          "A place for the puppy’s records, care instructions and current food."
        ]
      },
      {
        id: "at-the-handoff",
        title: "Take a minute at the handoff",
        paragraphs: [
          "Confirm where you’re meeting and leave a little time before you need to be back on the road. Ask when your puppy last ate and had a potty break, and how they’ve done in a carrier or car so far. Those answers give you something to work with on the drive.",
          "Keep the care instructions and your puppy’s records handy. If you have questions about pickup arrangements, get in touch before you set out."
        ],
        links: [
          { label: "Review puppy pickup and delivery", href: "/process/pickup-and-delivery" },
          { label: "See how the puppy process works", href: "/process/how-it-works" },
          { label: "Ask Red Ranch about pickup", href: "/contact" }
        ]
      },
      {
        id: "plan-breaks",
        title: "Leave room for breaks",
        paragraphs: [
          "Before a long drive, ask your veterinarian what kinds of potty stops make sense for your puppy’s age, vaccination history and the places you’ll pass through. Build some flexibility into the route so you have time to pull over and offer water.",
          "Once you’re parked, clip on the leash with the car doors still closed before taking your puppy outside. Keep someone with the puppy at stops. If you’re concerned about carsickness or your puppy seems unwell on the road, call your veterinarian for advice."
        ]
      },
      {
        id: "arrive-calmly",
        title: "Keep the arrival quiet",
        paragraphs: [
          "When you pull in, have the leash ready and head to the potty spot you planned. Then offer water and a quiet place to rest. If everyone’s eager to say hello, let the puppy get their bearings first. There’s plenty of time for a family photo later."
        ],
        links: [{ label: "Get ready for the first week with our new-puppy checklist", href: "/puppy-guide/new-puppy-checklist" }]
      }
    ],
    takeaway: "Set up the restraint before you leave, ask about the puppy’s last meal and potty break, and leave enough time to stop when you need to."
  },
  "puppy-crate-training-first-nights": {
    sections: [
      {
        id: "set-up-nearby",
        title: "Start with the crate nearby",
        paragraphs: [
          "If you’re using a crate at night, put it in your bedroom or just outside the door so you can hear your puppy. Make sure they have room to stand comfortably, turn around and stretch out. A crate is for safe rest, not punishment or long stretches without a break.",
          "Keep the setup simple. Check that the space is comfortable and ventilated, and that anything in the crate is safe for your puppy when you aren’t watching."
        ],
        links: [{ label: "What to set up before pickup", href: "/puppy-guide/new-puppy-checklist" }]
      },
      {
        id: "practice-before-bedtime",
        title: "Practice before everyone is tired",
        items: [
          "Leave the door open and let your puppy walk in for a treat on their own.",
          "When they’re relaxed going in, close the door briefly while you sit nearby. Open it again while they’re still comfortable.",
          "Build from a few comfortable moments rather than aiming for a set number of minutes. If they struggle, go back to a shorter, easier step."
        ],
        paragraphs: [
          "Try this when your puppy has already had a chance to potty and isn’t bursting with play energy. A few easy repetitions during the day give bedtime a familiar starting point."
        ]
      },
      {
        id: "make-potty-trips-boring",
        title: "Keep nighttime potty breaks boring",
        paragraphs: [
          "Take your puppy out right before bed. If they wake up after sleeping and start to fuss, consider whether they need to go again. Young puppies often need an overnight potty break. There’s no prize for making it through the first night without one.",
          "Use the same safe potty spot, keep the outing quiet, and praise them if they go. Then head right back to bed. Save playtime and the big reunion for morning."
        ]
      },
      {
        id: "fussing-or-distress",
        title: "A little fussing isn’t the same as panic",
        paragraphs: [
          "If your puppy just went potty and makes a few sleepy sounds that are already fading, give them a brief chance to settle while you’re nearby. If the crying grows louder or they’re frantically trying to get out, don’t wait it out. Check what they need, make the setup easier, and try a shorter session later.",
          "If they consistently panic or can’t settle even when you’re nearby, pause and get help from a qualified reward-based trainer or veterinary behavior professional. The goal is for the crate to feel safe, not to see how long your puppy can cry."
        ]
      },
      {
        id: "keep-the-routine-simple",
        title: "Keep the routine, adjust the pace",
        paragraphs: [
          "Potty, quiet time, bed. Repeat what works and change one thing at a time. If one night is rough, it doesn’t undo the good practice you did that afternoon. Start again with a step your puppy can handle comfortably."
        ],
        links: [{ label: "More answers for new puppy families", href: "/process/faq" }]
      }
    ],
    takeaway: "Practice while your puppy is calm, keep the crate close at night, and respond to needs without turning bedtime into playtime."
  },
  "first-puppy-harness-and-collar": {
    sections: [
      {
        id: "take-two-measurements",
        title: "Take two measurements while your puppy is standing",
        items: [
          "For the harness, measure around the widest part of the rib cage, usually just behind the front legs. Check whether the brand also asks for a neck measurement.",
          "For the collar, measure around the neck where the collar will sit.",
          "Use a soft tape. No tape? Use a piece of string and measure it against a ruler afterward."
        ],
        paragraphs: ["Compare the numbers with that brand’s chart. If you’re shopping before pickup, ask us whether a current measurement is available, or choose something you can exchange. A puppy can outgrow an old measurement fast."]
      },
      {
        id: "check-the-fit",
        title: "Try it on indoors before heading out",
        paragraphs: [
          "Look for a harness that adjusts and lets your puppy take normal steps. The straps should sit snugly without pinching the skin or rubbing behind the front legs. With a collar, you should be able to slide two fingers under it without leaving enough room for it to slip over the head.",
          "In a secure room, check that your puppy can walk, sit and turn comfortably. Gently check whether the harness shifts or could slide off if they back up. If it slips even at the smallest setting, wait until it fits or exchange it for a smaller size."
        ]
      },
      {
        id: "little-practice",
        title: "Keep the first try short",
        paragraphs: [
          "Let your puppy sniff the gear and pair putting it on with a treat. A short, relaxed practice indoors is plenty at first. Take it off again when you’re done and recheck the fit regularly as they grow, especially after a haircut.",
          "A walking harness is not automatically a car restraint. Use equipment designed for travel on the ride home."
        ],
        links: [
          { label: "Plan your puppy’s first ride home", href: "/puppy-guide/first-ride-home" },
          { label: "See our new-puppy checklist", href: "/puppy-guide/new-puppy-checklist" }
        ]
      }
    ],
    takeaway: "Measure first, try it on indoors, and buy for the puppy you’re bringing home, not the dog they’ll grow into."
  }
};

export const guideArticles = summaries.map(article => ({ ...article, ...contents[article.slug] }));
export const articleForPath = (path) => guideArticles.find((article) => articlePath(article) === path);
