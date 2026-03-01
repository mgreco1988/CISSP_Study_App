import json
import os
import random
from datetime import datetime
from flask import Flask, render_template, request, jsonify, session

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", os.urandom(24))

QUESTIONS_FILE = os.path.join(os.path.dirname(__file__), "questions.json")
TRACKER_FILE = os.path.join(os.path.dirname(__file__), "tracker.json")


def load_questions():
    with open(QUESTIONS_FILE, "r") as f:
        return json.load(f)


def load_tracker():
    if os.path.exists(TRACKER_FILE):
        with open(TRACKER_FILE, "r") as f:
            return json.load(f)
    return {"incorrect": [], "history": [], "stats": {}}


def save_tracker(tracker):
    with open(TRACKER_FILE, "w") as f:
        json.dump(tracker, f, indent=2)


@app.route("/")
def index():
    data = load_questions()
    domains = [{"id": d["id"], "name": d["name"], "count": len(d["questions"])} for d in data["domains"]]
    tracker = load_tracker()
    incorrect_count = len(tracker["incorrect"])
    return render_template("index.html", domains=domains, incorrect_count=incorrect_count)


@app.route("/api/questions")
def get_questions():
    domain_id = request.args.get("domain_id", type=int)
    mode = request.args.get("mode", "domain")
    data = load_questions()

    if mode == "review":
        tracker = load_tracker()
        if not tracker["incorrect"]:
            return jsonify({"questions": [], "domain_name": "Review - Incorrect Questions"})
        incorrect_ids = {item["question_id"] for item in tracker["incorrect"]}
        questions = []
        for domain in data["domains"]:
            for q in domain["questions"]:
                if q["id"] in incorrect_ids:
                    questions.append({**q, "domain_name": domain["name"]})
        random.shuffle(questions)
        return jsonify({"questions": questions, "domain_name": "Review - Incorrect Questions"})

    if mode == "all":
        questions = []
        for domain in data["domains"]:
            for q in domain["questions"]:
                questions.append({**q, "domain_name": domain["name"]})
        random.shuffle(questions)
        return jsonify({"questions": questions, "domain_name": "All Domains"})

    for domain in data["domains"]:
        if domain["id"] == domain_id:
            questions = [{**q, "domain_name": domain["name"]} for q in domain["questions"]]
            random.shuffle(questions)
            return jsonify({"questions": questions, "domain_name": domain["name"]})

    return jsonify({"questions": [], "domain_name": "Unknown"})


@app.route("/api/submit", methods=["POST"])
def submit_answer():
    body = request.get_json()
    question_id = body.get("question_id")
    selected = body.get("selected")
    domain_name = body.get("domain_name", "")

    data = load_questions()
    question = None
    for domain in data["domains"]:
        for q in domain["questions"]:
            if q["id"] == question_id:
                question = q
                break
        if question:
            break

    if not question:
        return jsonify({"error": "Question not found"}), 404

    correct = selected == question["answer"]
    tracker = load_tracker()

    # Record in history
    tracker["history"].append({
        "question_id": question_id,
        "selected": selected,
        "correct": correct,
        "timestamp": datetime.now().isoformat(),
    })

    # Update stats per domain
    if domain_name not in tracker["stats"]:
        tracker["stats"][domain_name] = {"correct": 0, "incorrect": 0, "total": 0}
    tracker["stats"][domain_name]["total"] += 1
    if correct:
        tracker["stats"][domain_name]["correct"] += 1
        # Remove from incorrect list if answered correctly
        tracker["incorrect"] = [
            item for item in tracker["incorrect"] if item["question_id"] != question_id
        ]
    else:
        tracker["stats"][domain_name]["incorrect"] += 1
        # Add to incorrect list if not already there
        existing_ids = {item["question_id"] for item in tracker["incorrect"]}
        if question_id not in existing_ids:
            tracker["incorrect"].append({
                "question_id": question_id,
                "domain_name": domain_name,
                "first_missed": datetime.now().isoformat(),
            })

    save_tracker(tracker)

    return jsonify({
        "correct": correct,
        "correct_answer": question["answer"],
        "explanation": question["explanation"],
    })


@app.route("/api/stats")
def get_stats():
    tracker = load_tracker()
    return jsonify({
        "stats": tracker["stats"],
        "incorrect_count": len(tracker["incorrect"]),
        "total_answered": len(tracker["history"]),
    })


@app.route("/api/reset", methods=["POST"])
def reset_tracker():
    save_tracker({"incorrect": [], "history": [], "stats": {}})
    return jsonify({"success": True})


if __name__ == "__main__":
    app.run(debug=True, port=5000)
